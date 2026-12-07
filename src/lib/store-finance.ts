import type { Prisma, StoreAccountDirection } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { StoreError } from "@/lib/store-stock";

export const accountsPath = "/admin/operacao/contas";
export const suppliersPath = "/admin/operacao/fornecedores";
export const purchasesPath = "/admin/operacao/compras";
export const reportsPath = "/admin/operacao/relatorios";

export const settlementMethods = {
  PIX: "Pix", CASH: "Dinheiro", TRANSFER: "Transferência", BOLETO: "Boleto", CARD: "Cartão", OTHER: "Outro",
} as const;
export const shopToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Maceio" }).format(now);
export const dayValue = (date: Date) => date.toISOString().slice(0, 10);
export const displayDay = (date: Date) => dayValue(date).split("-").reverse().join("/");

export function accountStatus(account: { canceledAt: Date | null; settled: number; amount: number; dueDate: Date }, today = shopToday()) {
  if (account.canceledAt) return "Cancelada";
  if (account.settled === account.amount) return "Quitada";
  if (dayValue(account.dueDate) < today) return "Vencida";
  return account.settled ? "Parcial" : "Em aberto";
}

async function lockAccount(tx: Prisma.TransactionClient, id: string) {
  const [account] = await tx.$queryRaw<{ id: string; amount: number; settled: number; canceledAt: Date | null; receiptKey: string | null }[]>`
    SELECT id, amount, settled, "canceledAt", "receiptKey" FROM "StoreAccount" WHERE id = ${id} FOR UPDATE
  `;
  if (!account) throw new StoreError("Conta não encontrada.");
  return account;
}

type NewAccount = {
  requestId: string; direction: StoreAccountDirection; description: string; counterparty: string; amount: number;
  dueDate: Date; supplierId?: string; customerId?: string; receiptKey?: string;
};

export async function createAccount(input: NewAccount, operator: string) {
  if (input.receiptKey && input.direction !== "PAYABLE") throw new StoreError("Uma nota de entrada deve ficar em contas a pagar.");
  return prisma.$transaction(async tx => {
    const receipt = input.receiptKey ? await tx.storeGoodsReceipt.findUnique({
      where: { key: input.receiptKey }, include: { purchase: { select: { supplierId: true } } },
    }) : null;
    if (input.receiptKey && !receipt) throw new StoreError("A nota não consta no histórico de entradas.");
    const supplierId = receipt?.purchase?.supplierId ?? input.supplierId ??
      (receipt?.supplierTaxId ? (await tx.storeSupplier.findUnique({ where: { taxId: receipt.supplierTaxId }, select: { id: true } }))?.id : undefined);
    const supplier = supplierId && input.direction === "PAYABLE" ? await tx.storeSupplier.findUnique({
      where: { id: supplierId }, select: { id: true, name: true, active: true, taxId: true },
    }) : null;
    const customer = input.customerId && input.direction === "RECEIVABLE" ? await tx.storeCustomer.findUnique({
      where: { id: input.customerId }, select: { id: true, name: true },
    }) : null;
    if (input.supplierId && (!supplier || (!receipt && !supplier.active))) throw new StoreError("Selecione um fornecedor ativo.");
    if (input.customerId && !customer) throw new StoreError("Selecione novamente o cliente.");
    if (receipt?.supplierTaxId && supplier?.taxId && receipt.supplierTaxId !== supplier.taxId) {
      throw new StoreError("O documento deste fornecedor diverge do documento da nota.");
    }
    const counterparty = supplier?.name ?? customer?.name ?? receipt?.supplier ?? input.counterparty;
    const amount = receipt?.total ?? input.amount;
    if (!counterparty || !input.description || !Number.isSafeInteger(amount) || amount <= 0) throw new StoreError("Informe a descrição, a pessoa ou empresa e um valor positivo.");
    await tx.storeAccount.createMany({ data: {
      requestId: input.requestId, direction: input.direction, description: input.description, counterparty, amount,
      dueDate: input.dueDate, supplierId: supplier?.id, customerId: customer?.id, receiptKey: receipt?.key, createdBy: operator,
    }, skipDuplicates: true });
    const account = await tx.storeAccount.findUnique({ where: { requestId: input.requestId }, select: { id: true } });
    if (account) return account;
    const existing = receipt && await tx.storeAccount.findUnique({ where: { receiptKey: receipt.key }, select: { id: true } });
    if (existing) return existing;
    throw new StoreError("Não foi possível criar a conta.");
  });
}

export async function editAccount(id: string, data: { description: string; dueDate: Date; amount?: number }) {
  return prisma.$transaction(async tx => {
    const account = await lockAccount(tx, id);
    if (account.canceledAt || account.settled === account.amount) throw new StoreError("Esta conta já está encerrada.");
    if (data.amount !== undefined && (account.receiptKey || account.settled > 0 || !Number.isSafeInteger(data.amount) || data.amount <= 0)) {
      throw new StoreError("O valor está vinculado a uma nota fiscal ou a uma baixa registrada.");
    }
    return tx.storeAccount.update({ where: { id }, data });
  });
}

export async function settleAccount(input: {
  id: string; requestId: string; amount: number; method: keyof typeof settlementMethods; settledOn: Date;
}, operator: string) {
  return prisma.$transaction(async tx => {
    const account = await lockAccount(tx, input.id);
    const existing = await tx.storeSettlement.findUnique({ where: { requestId: input.requestId } });
    if (existing?.accountId === account.id) return existing;
    if (account.canceledAt) throw new StoreError("A conta foi cancelada.");
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || input.amount > account.amount - account.settled) {
      throw new StoreError("O valor informado excede o saldo em aberto ou é inválido.");
    }
    if (dayValue(input.settledOn) > shopToday()) throw new StoreError("Informe a data em que o pagamento ocorreu.");
    const payment = await tx.storeSettlement.create({ data: {
      accountId: account.id, requestId: input.requestId, amount: input.amount, method: input.method, settledOn: input.settledOn, operator,
    } });
    await tx.storeAccount.update({ where: { id: account.id }, data: { settled: { increment: input.amount } } });
    return payment;
  });
}

export async function reverseSettlement(id: string, paymentId: string, reason: string, operator: string) {
  return prisma.$transaction(async tx => {
    const account = await lockAccount(tx, id);
    const payment = await tx.storeSettlement.findUnique({ where: { id: paymentId, accountId: id } });
    if (!payment) throw new StoreError("Baixa não encontrada.");
    if (payment.reversedAt) return;
    await tx.storeSettlement.update({ where: { id: payment.id }, data: { reversedAt: new Date(), reversedBy: operator, reverseReason: reason } });
    await tx.storeAccount.update({ where: { id }, data: { settled: account.settled - payment.amount } });
  });
}

export async function cancelAccount(id: string, reason: string, operator: string) {
  return prisma.$transaction(async tx => {
    const account = await lockAccount(tx, id);
    if (account.canceledAt) return;
    if (account.settled) throw new StoreError("Estorne as baixas da conta antes de cancelar.");
    await tx.storeAccount.update({ where: { id }, data: { canceledAt: new Date(), canceledBy: operator, cancelReason: reason } });
  });
}
