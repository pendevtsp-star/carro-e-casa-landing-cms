export const storePayments = ["CASH", "PIX", "DEBIT", "CREDIT"] as const;
export type StorePaymentOption = (typeof storePayments)[number];

export const storePaymentLabels: Record<StorePaymentOption, string> = {
  CASH: "Dinheiro",
  PIX: "Pix",
  DEBIT: "Débito",
  CREDIT: "Crédito",
};

export const stockMovementLabels = {
  COUNT: "Conferência de estoque",
  COUNTER_SALE: "Venda no balcão",
  COUNTER_RETURN: "Devolução no balcão",
  ONLINE_SALE: "Pedido online confirmado",
  ONLINE_RETURN: "Retorno de pedido online",
  GOODS_RECEIPT: "Entrada de mercadoria por NF-e",
};

export const saleNumber = (n: number) => "B-" + n.toString().padStart(6, "0");
export const storeDateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Maceio",
});
