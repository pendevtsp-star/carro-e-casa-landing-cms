export const adminRoles = ["owner", "admin", "seller", "cashier", "stock", "editor", "media", "catalog"] as const;

export type AdminRole = (typeof adminRoles)[number];

export type AdminCapability =
  | "manageSite"
  | "manageContent"
  | "manageMedia"
  | "manageUsers"
  | "viewMetrics"
  | "manageCatalog"
  | "manageOrders"
  | "manageStore"
  | "operateCounter"
  | "manageCash"
  | "manageStock";

export const roleLabels: Record<AdminRole, string> = {
  owner: "Sócio / proprietário",
  admin: "Administrador",
  seller: "Vendedor de balcão",
  cashier: "Operador de caixa",
  stock: "Estoquista",
  editor: "Editor de conteúdo",
  media: "Social mídia",
  catalog: "Operação do catálogo",
};

export const roleDescriptions: Record<AdminRole, string> = {
  owner: "Acesso completo à loja, equipe e site.",
  admin: "Administra a loja, o site e os acessos dos funcionários.",
  seller: "Faz vendas no balcão aberto, cria orçamentos e imprime comprovantes.",
  cashier: "Abre e fecha o caixa, registra vendas e devoluções e cria orçamentos.",
  stock: "Confere o saldo físico, importa e exporta planilhas e imprime etiquetas.",
  editor: "Edita conteúdo da landing, marcas, categorias, FAQ e páginas.",
  media: "Gerencia biblioteca de mídia e carrossel.",
  catalog: "Gerencia produtos, promoções, entrega e pedidos online.",
};

const management: AdminCapability[] = [
  "manageSite", "manageContent", "manageMedia", "manageUsers", "viewMetrics", "manageCatalog",
  "manageOrders", "manageStore", "operateCounter", "manageCash", "manageStock",
];

const permissions: Record<AdminRole, AdminCapability[]> = {
  owner: management,
  admin: management,
  seller: ["operateCounter"],
  cashier: ["operateCounter", "manageCash"],
  stock: ["manageStock"],
  editor: ["manageContent", "manageMedia", "viewMetrics"],
  media: ["manageMedia"],
  catalog: ["manageCatalog", "manageOrders"],
};

export function normalizeAdminRole(role?: string | null): AdminRole {
  return adminRoles.includes(role as AdminRole) ? (role as AdminRole) : "editor";
}

export function can(role: string | null | undefined, capability: AdminCapability) {
  return adminRoles.includes(role as AdminRole) && permissions[role as AdminRole].includes(capability);
}

export function canAccessAdminPath(role: string | null | undefined, href: string) {
  if (href === "/admin") return true;
  if (href === "/admin/catalogo" || href.startsWith("/admin/catalogo/")) return can(role, "manageCatalog");
  if (href.startsWith("/admin/operacao/")) {
    if (/^\/admin\/operacao\/(balcao|orcamentos)(?:\/|$)/.test(href)) return can(role, "operateCounter");
    if (/^\/admin\/operacao\/caixa(?:\/|$)/.test(href)) return can(role, "manageCash");
    if (/^\/admin\/operacao\/estoque(?:\/|$)/.test(href)) return can(role, "manageStock");
    return can(role, "manageStore");
  }
  if (href === "/admin/pedidos") return can(role, "manageOrders");
  if (href === "/admin/usuarios") return can(role, "manageUsers");
  if (href === "/admin/metricas") return can(role, "viewMetrics");
  if (["/admin/configuracoes", "/admin/seo"].includes(href)) return can(role, "manageSite");
  if (["/admin/midia", "/admin/carrossel"].includes(href)) return can(role, "manageMedia");
  return can(role, "manageContent");
}
