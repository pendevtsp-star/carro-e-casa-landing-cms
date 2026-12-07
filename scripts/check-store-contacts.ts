import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { canAccessAdminPath } from "../src/lib/admin-permissions";
import { prisma } from "../src/lib/prisma";
import { assignDeliveryCarrier } from "../src/lib/store-carriers";
import { assignPurchaseCarrier, changePurchase, savePurchase } from "../src/lib/store-purchases";
import { attachAdminToTeam, saveTeamProfile } from "../src/lib/store-team";

async function main() {
  const db = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(db.hostname, "127.0.0.1");
  assert.equal(db.pathname, "/carro_gestao_test");
  assert.equal(canAccessAdminPath("owner", "/admin/equipe"), true);
  assert.equal(canAccessAdminPath("catalog", "/admin/equipe"), false);
  assert.equal(canAccessAdminPath("catalog", "/admin/operacao/transportadoras"), false);

  const ref = randomUUID().slice(0, 10);
  const carrier = await prisma.storeCarrier.create({ data: { name: "Transportadora de teste " + ref } });
  const replacement = await prisma.storeCarrier.create({ data: { name: "Segunda transportadora " + ref } });
  const disabled = await prisma.storeCarrier.create({ data: { name: "Transportadora inativa " + ref, active: false } });
  const order = (fulfillment: "DELIVERY" | "PICKUP", suffix: string) => prisma.catalogOrder.create({ data: {
    requestId: randomUUID(), code: "ENTREGA-" + ref + suffix, quoteKey: ref, fulfillment,
    subtotal: 2000, discount: 0, promotion: 0, total: 2000,
  } });
  const delivery = await order("DELIVERY", "D");
  const pickup = await order("PICKUP", "P");
  await assignDeliveryCarrier(delivery.id, carrier.id, null);
  await assert.rejects(assignDeliveryCarrier(delivery.id, replacement.id, null), /mudou/);
  await assert.rejects(assignDeliveryCarrier(delivery.id, disabled.id, carrier.id), /ativa/);
  await assert.rejects(assignDeliveryCarrier(pickup.id, carrier.id, null), /em andamento/);
  await assignDeliveryCarrier(delivery.id, replacement.id, carrier.id);
  await prisma.storeCarrier.update({ where: { id: replacement.id }, data: { active: false } });
  await assignDeliveryCarrier(delivery.id, replacement.id, replacement.id);
  assert.equal((await prisma.catalogOrder.findUniqueOrThrow({ where: { id: delivery.id } })).carrierId, replacement.id);
  await prisma.catalogOrder.update({ where: { id: delivery.id }, data: { status: "CONFIRMED", progress: "COMPLETED" } });
  await assert.rejects(assignDeliveryCarrier(delivery.id, null, replacement.id), /em andamento/);

  const category = await prisma.catalogCategory.upsert({ where: { name: "Cadastro de teste" },
    create: { name: "Cadastro de teste", key: "cadastro-teste" }, update: {} });
  const product = await prisma.catalogProduct.create({ data: { code: "CONT-" + ref, slug: "cont-" + ref, name: "Item de teste",
    category: category.name, summary: "", description: "", imageUrl: "", price: 3000, physicalStock: 3 } });
  const supplier = await prisma.storeSupplier.create({ data: { name: "Fornecedor de teste " + ref } });
  const input = { requestId: randomUUID(), supplierId: supplier.id, carrierId: carrier.id, expectedOn: null, notes: null,
    lines: [{ productId: product.id, quantity: 2, unitCost: 2000 }] };
  const purchase = await savePurchase(input, "Teste");
  assert.equal(purchase.carrierId, carrier.id);
  await assert.rejects(savePurchase({ ...input, carrierId: disabled.id, requestId: randomUUID() }, "Teste"), /ativa/);
  const ordered = await changePurchase(purchase.id, "ORDERED", purchase.updatedAt.toISOString());
  await assert.rejects(assignPurchaseCarrier(ordered.id, disabled.id, ordered.updatedAt.toISOString()), /ativa/);
  await assert.rejects(assignPurchaseCarrier(ordered.id, null, "2020-01-01T00:00:00.000Z"), /mudou/);
  await assignPurchaseCarrier(ordered.id, null, ordered.updatedAt.toISOString());
  const current = await prisma.storePurchase.findUniqueOrThrow({ where: { id: ordered.id } });
  assert.equal(current.carrierId, null);
  await changePurchase(current.id, "CANCELED", current.updatedAt.toISOString(), "Teste");
  await assert.rejects(assignPurchaseCarrier(current.id, carrier.id, current.updatedAt.toISOString()), /encerrado/);
  assert.equal((await prisma.catalogProduct.findUniqueOrThrow({ where: { id: product.id } })).physicalStock, 3);

  const profile = await saveTeamProfile({ name: "Pessoa de teste", jobTitle: "Expedição", email: null, phone: null, active: true }, "owner");
  const createUser = async (suffix: string, role = "stock", teamId?: string) => prisma.$transaction(async tx => {
    const user = await tx.adminUser.create({ data: {
      name: "Usuário de teste " + suffix, email: ref + suffix + "@example.invalid", role, extraRoles: role === "stock" ? ["cashier"] : [],
      passwordHash: "teste sem login",
    } });
    await attachAdminToTeam(tx, user, teamId);
    return user;
  });
  const user = await createUser("A", "stock", "id" in profile ? profile.id : "");
  const member = await prisma.storeTeamMember.findUniqueOrThrow({ where: { userId: user.id } });
  assert.equal(member.jobTitle, "Expedição");
  await assert.rejects(createUser("B", "stock", member.id), /já está vinculada/);
  assert.equal(await prisma.adminUser.count({ where: { email: ref + "B@example.invalid" } }), 0);
  await saveTeamProfile({ id: member.id, version: member.updatedAt.toISOString(), name: "Ignorar mudança",
    jobTitle: "Estoque", email: null, phone: "82912345678", active: false }, "owner");
  const updated = await prisma.adminUser.findUniqueOrThrow({ where: { id: user.id }, include: { teamMember: true } });
  assert.equal(updated.name, user.name);
  assert.equal(updated.isActive, true);
  assert.deepEqual(updated.extraRoles, ["cashier"]);
  assert.equal(updated.teamMember?.jobTitle, "Estoque");
  await prisma.adminUser.delete({ where: { id: user.id } });
  assert.equal((await prisma.storeTeamMember.findUniqueOrThrow({ where: { id: member.id } })).userId, null);

  const owner = await createUser("C", "owner");
  const ownerProfile = await prisma.storeTeamMember.findUniqueOrThrow({ where: { userId: owner.id } });
  await assert.rejects(saveTeamProfile({ id: ownerProfile.id, version: ownerProfile.updatedAt.toISOString(), name: owner.name,
    jobTitle: null, email: null, phone: null, active: true }, "admin"), /gerenciada pelos sócios/);
  console.log("Vínculos de logística, inativação, pedidos encerrados, fichas e permissões conferidos.");
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
