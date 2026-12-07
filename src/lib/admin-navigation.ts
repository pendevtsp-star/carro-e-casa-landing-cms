import {
  BarChart3, Calculator, CircleHelp, ClipboardList, FileText, GalleryHorizontal, House, Image as ImageIcon, LayoutDashboard,
  ListTree, Package, Percent, ScanBarcode, Search, Settings, ShoppingBag, SlidersHorizontal, Star, Tags, TicketPercent, Truck, Users, Wallet, Printer,
  type LucideIcon,
} from "lucide-react";
import { canAccessAdminPath, type AdminAccess } from "@/lib/admin-permissions";

type NavItem = { label: string; href: string; icon: LucideIcon };

export const adminOverview: NavItem = { label: "Visão geral", href: "/admin", icon: LayoutDashboard };

const groups: { label: string; icon: LucideIcon; items: NavItem[] }[] = [
  { label: "Operação da loja", icon: ScanBarcode, items: [
    { label: "Saúde da loja", href: "/admin/operacao/saude", icon: BarChart3 },
    { label: "Balcão", href: "/admin/operacao/balcao", icon: ScanBarcode },
    { label: "Clientes", href: "/admin/operacao/clientes", icon: Users },
    { label: "Caixa", href: "/admin/operacao/caixa", icon: Wallet },
    { label: "Orçamentos", href: "/admin/operacao/orcamentos", icon: FileText },
    { label: "Estoque físico", href: "/admin/operacao/estoque", icon: Package },
    { label: "Entrada de mercadoria", href: "/admin/operacao/entradas", icon: Truck },
    { label: "Markup", href: "/admin/operacao/markup", icon: Calculator },
    { label: "Impressão", href: "/admin/operacao/impressao", icon: Printer },
  ] },
  { label: "Financeiro e compras", icon: Wallet, items: [
    { label: "Contas a pagar e receber", href: "/admin/operacao/contas", icon: Wallet },
    { label: "Fornecedores", href: "/admin/operacao/fornecedores", icon: Truck },
    { label: "Pedidos de compra", href: "/admin/operacao/compras", icon: ClipboardList },
    { label: "Relatórios", href: "/admin/operacao/relatorios", icon: BarChart3 },
  ] },
  { label: "Loja online", icon: ShoppingBag, items: [
    { label: "Pedidos online", href: "/admin/pedidos", icon: ShoppingBag },
    { label: "Produtos e estoque", href: "/admin/catalogo", icon: Package },
    { label: "Categorias da loja", href: "/admin/catalogo/categorias", icon: ListTree },
    { label: "Promoções", href: "/admin/catalogo/promocoes", icon: Percent },
    { label: "Cupons", href: "/admin/catalogo/cupons", icon: TicketPercent },
    { label: "Regras de desconto", href: "/admin/catalogo/regras", icon: SlidersHorizontal },
    { label: "Pagamento e entrega", href: "/admin/catalogo/configuracoes", icon: Truck },
  ] },
  { label: "Site institucional", icon: House, items: [
    { label: "Página inicial", href: "/admin/home", icon: House },
    { label: "Banners", href: "/admin/carrossel", icon: GalleryHorizontal },
    { label: "Marcas", href: "/admin/marcas", icon: Tags },
    { label: "Categorias do site", href: "/admin/categorias", icon: ListTree },
    { label: "Avaliações", href: "/admin/avaliacoes", icon: Star },
    { label: "Perguntas frequentes", href: "/admin/faq", icon: CircleHelp },
    { label: "Páginas legais", href: "/admin/paginas-legais", icon: FileText },
    { label: "Biblioteca de mídia", href: "/admin/midia", icon: ImageIcon },
  ] },
  { label: "Administração", icon: Settings, items: [
    { label: "Métricas do site", href: "/admin/metricas", icon: BarChart3 },
    { label: "Configurações do site", href: "/admin/configuracoes", icon: Settings },
    { label: "SEO", href: "/admin/seo", icon: Search },
    { label: "Usuários", href: "/admin/usuarios", icon: Users },
  ] },
];

export function adminNavigation(access: AdminAccess | string) {
  return groups
    .map(group => ({ ...group, items: group.items.filter(item => canAccessAdminPath(access, item.href)) }))
    .filter(group => group.items.length);
}

export function currentAdminNavigation(access: AdminAccess | string, pathname: string) {
  return adminNavigation(access).flatMap(group => group.items.map(item => ({ item, group: group.label })))
    .filter(({ item }) => pathname === item.href || pathname.startsWith(item.href + "/"))
    .sort((a, b) => b.item.href.length - a.item.href.length)[0];
}
