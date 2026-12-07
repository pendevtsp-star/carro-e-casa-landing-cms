export const adminRoles = ["owner", "admin", "seller", "cashier", "stock", "editor", "media", "catalog"] as const;

export type AdminRole = (typeof adminRoles)[number];

export const operationalRoles = ["seller", "cashier", "stock", "editor", "media", "catalog"] as const satisfies readonly AdminRole[];
export type AdminAccess = { role: string; extraRoles?: readonly string[] };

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
  seller: "Faz vendas no balcão aberto, cria pedidos e orçamentos e imprime comprovantes.",
  cashier: "Abre e fecha o caixa, registra vendas e devoluções e cria pedidos e orçamentos.",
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

export function additionalAdminRoles(role: string, selected: readonly string[] = []) {
  if (role === "owner" || role === "admin") return [];
  return operationalRoles.filter(candidate => candidate !== role && selected.includes(candidate));
}

export function can(access: AdminAccess | string | null | undefined, capability: AdminCapability) {
  const role = typeof access === "string" ? access : access?.role;
  if (!adminRoles.includes(role as AdminRole)) return false;
  if (permissions[role as AdminRole].includes(capability)) return true;
  return typeof access === "object" && access !== null && additionalAdminRoles(role!, access.extraRoles)
    .some(extra => permissions[extra].includes(capability));
}

export function canAccessAdminPath(access: AdminAccess | string | null | undefined, href: string) {
  if (href === "/admin") return true;
  if (href === "/admin/catalogo" || href.startsWith("/admin/catalogo/")) return can(access, "manageCatalog");
  if (href.startsWith("/admin/operacao/")) {
    if (/^\/admin\/operacao\/(balcao|orcamentos|pedidos-venda|clientes)(?:\/|$)/.test(href)) return can(access, "operateCounter");
    if (/^\/admin\/operacao\/caixa(?:\/|$)/.test(href)) return can(access, "manageCash");
    if (/^\/admin\/operacao\/(estoque|entradas)(?:\/|$)/.test(href)) return can(access, "manageStock");
    return can(access, "manageStore");
  }
  if (href === "/admin/pedidos") return can(access, "manageOrders");
  if (href === "/admin/usuarios" || href === "/admin/equipe") return can(access, "manageUsers");
  if (href === "/admin/metricas") return can(access, "viewMetrics");
  if (["/admin/configuracoes", "/admin/seo"].includes(href)) return can(access, "manageSite");
  if (["/admin/midia", "/admin/carrossel"].includes(href)) return can(access, "manageMedia");
  return can(access, "manageContent");
}
