import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { StoreError } from "@/lib/store-stock";

export const teamPath = "/admin/equipe";

export async function attachAdminToTeam(
  tx: Prisma.TransactionClient,
  user: { id: string; name: string; isActive: boolean },
  existingId?: string,
) {
  const data = { userId: user.id, name: user.name, active: user.isActive };
  if (!existingId) return tx.storeTeamMember.create({ data });
  const linked = await tx.storeTeamMember.updateMany({ where: { id: existingId, userId: null }, data });
  if (!linked.count) throw new StoreError("A ficha de equipe já está vinculada ou foi removida. Selecione novamente.");
}

export async function saveTeamProfile(input: {
  id?: string; version?: string; name: string; jobTitle: string | null; phone: string | null; email: string | null; active: boolean;
}, actorRole: string) {
  const { id, version, ...data } = input;
  if (!id) {
    if (data.name.trim().length < 2) throw new StoreError("Informe o nome da pessoa.");
    return prisma.storeTeamMember.create({ data });
  }
  return prisma.$transaction(async tx => {
    const member = await tx.storeTeamMember.findUnique({
      where: { id }, select: { id: true, userId: true, updatedAt: true, user: { select: { role: true } } },
    });
    if (!member || member.updatedAt.toISOString() !== version) throw new StoreError("A ficha mudou. Confira os dados antes de salvar.");
    if (member.user?.role === "owner" && actorRole !== "owner") throw new StoreError("A ficha de um sócio é gerenciada pelos sócios.");
    if (!member.userId && data.name.trim().length < 2) throw new StoreError("Informe o nome da pessoa.");
    const fields = { jobTitle: data.jobTitle, phone: data.phone, email: data.email };
    const updated = await tx.storeTeamMember.updateMany({
      where: { id, updatedAt: member.updatedAt, userId: member.userId },
      data: member.userId ? fields : { ...fields, name: data.name, active: data.active },
    });
    if (!updated.count) throw new StoreError("A ficha mudou. Confira os dados antes de salvar.");
    return updated;
  });
}
