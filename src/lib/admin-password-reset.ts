import { createHash, randomBytes } from "node:crypto";
import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const validToken = /^[A-Za-z0-9_-]{43}$/;
const validityMs = 24 * 60 * 60 * 1000;
const newPassword = z.string().min(12).refine(value => Buffer.byteLength(value, "utf8") <= 72);
export const invalidPasswordReset = "Este link é inválido, expirou ou já foi usado. Peça um novo a um administrador.";

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueAdminPasswordReset(userId: string, includeOwner = true) {
  const token = randomBytes(32).toString("base64url");
  const updated = await prisma.adminUser.updateMany({
    where: { id: userId, isActive: true, ...(includeOwner ? {} : { role: { not: "owner" } }) },
    data: { passwordResetHash: digest(token), passwordResetUntil: new Date(Date.now() + validityMs) },
  });
  return updated.count ? token : null;
}

export async function redeemAdminPasswordReset(token: unknown, password: unknown, confirmation: unknown) {
  if (typeof token !== "string" || !validToken.test(token)) return invalidPasswordReset;
  const parsed = newPassword.safeParse(password);
  if (!parsed.success) return "Use ao menos 12 caracteres e uma senha de até 72 bytes.";
  if (parsed.data !== confirmation) return "As senhas precisam ser iguais.";

  const passwordResetHash = digest(token);
  const eligibility = () => ({ passwordResetHash, isActive: true, passwordResetUntil: { gt: new Date() } });
  const current = await prisma.adminUser.findFirst({ where: eligibility(), select: { id: true } });
  if (!current) return invalidPasswordReset;

  const passwordHash = await hash(parsed.data, 12);
  const updated = await prisma.adminUser.updateMany({
    where: { id: current.id, ...eligibility() },
    data: { passwordHash, passwordVersion: { increment: 1 }, passwordResetHash: null, passwordResetUntil: null },
  });
  return updated.count ? null : invalidPasswordReset;
}
