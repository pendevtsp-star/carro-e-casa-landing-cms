import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { invalidPasswordReset, issueAdminPasswordReset, redeemAdminPasswordReset } from "../src/lib/admin-password-reset";
import { prisma } from "../src/lib/prisma";

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/catalog_preview");
  const oldPassword = randomUUID();
  const firstPassword = randomUUID();
  const secondPassword = randomUUID();
  const user = await prisma.adminUser.create({ data: {
    name: "Conta fictícia de recuperação", email: "qa-" + randomUUID() + "@example.test",
    role: "catalog", passwordHash: await hash(oldPassword, 12),
  } });
  try {
    const firstLink = await issueAdminPasswordReset(user.id);
    const activeLink = await issueAdminPasswordReset(user.id);
    assert.ok(firstLink && activeLink && firstLink !== activeLink);
    const issued = await prisma.adminUser.findUniqueOrThrow({ where: { id: user.id } });
    assert.match(issued.passwordResetHash ?? "", /^[a-f\d]{64}$/);
    assert.notEqual(issued.passwordResetHash, activeLink);
    assert.ok(await compare(oldPassword, issued.passwordHash));
    assert.match(await redeemAdminPasswordReset(activeLink, firstPassword, secondPassword) ?? "", /iguais/);
    assert.equal(await redeemAdminPasswordReset(firstLink, firstPassword, firstPassword), invalidPasswordReset);

    const results = await Promise.all([
      redeemAdminPasswordReset(activeLink, firstPassword, firstPassword),
      redeemAdminPasswordReset(activeLink, secondPassword, secondPassword),
    ]);
    assert.equal(results.filter(result => result === null).length, 1);
    const saved = await prisma.adminUser.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(saved.passwordVersion, 1);
    assert.equal(saved.passwordResetHash, null);
    assert.equal(saved.passwordResetUntil, null);
    assert.equal(saved.role, user.role);
    assert.ok(await compare(results[0] === null ? firstPassword : secondPassword, saved.passwordHash));
    assert.equal(await compare(oldPassword, saved.passwordHash), false);
    assert.equal(await redeemAdminPasswordReset(activeLink, firstPassword, firstPassword), invalidPasswordReset);

    const expiring = await issueAdminPasswordReset(user.id);
    await prisma.adminUser.update({ where: { id: user.id }, data: { passwordResetUntil: new Date(0) } });
    assert.equal(await redeemAdminPasswordReset(expiring, firstPassword, firstPassword), invalidPasswordReset);
    const deactivated = await issueAdminPasswordReset(user.id);
    await prisma.adminUser.update({ where: { id: user.id }, data: { isActive: false } });
    assert.equal(await redeemAdminPasswordReset(deactivated, firstPassword, firstPassword), invalidPasswordReset);
    assert.equal(await issueAdminPasswordReset(user.id), null);
    console.log("Redefinição de senha: expiração, concorrência, uso único, versão da sessão e conta inativa verificados.");
  } finally {
    await prisma.adminUser.delete({ where: { id: user.id } });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
