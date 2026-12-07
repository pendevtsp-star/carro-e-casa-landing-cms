import {
  BarChart3, Calculator, CircleHelp, ClipboardList, FileText, GalleryHorizontal, House, Image as ImageIcon, LayoutDashboard,
  ListTree, Package, Percent, ScanBarcode, Search, Settings, ShoppingBag, SlidersHorizontal, Star, Tags, TicketPercent, Truck, Users, Wallet, Printer,
  type LucideIcon,
} from "lucide-react";
import { canAccessAdminPath, type AdminAccess } from "@/lib/admin-permissions";

export type NavItem = { label: string; href: string; icon: LucideIcon; section?: string };

export const adminOverview: NavItem = { label: "Visão geral", href: "/admin", icon: LayoutDashboard };

const groups: { label: string; icon: LucideIcon; items: NavItem[] }[] = [
  { label: "Operação da loja", icon: ScanBarcode, items: [
    { label: "Saúde da loja", href: "/admin/operacao/saude", icon: BarChart3 },
    { label: "Balcão", section: "Atendimento", href: "/admin/operacao/balcao", icon: ScanBarcode },
    { label: "Clientes", section: "Atendimento", href: "/admin/operacao/clientes", icon: Users },
    { label: "Caixa", section: "Atendimento", href: "/admin/operacao/caixa", icon: Wallet },
    { label: "Orçamentos", section: "Atendimento", href: "/admin/operacao/orcamentos", icon: FileText },
    { label: "Pedidos de venda", section: "Atendimento", href: "/admin/operacao/pedidos-venda", icon: ClipboardList },
    { label: "Estoque físico", section: "Estoque e preços", href: "/admin/operacao/estoque", icon: Package },
    { label: "Entrada de mercadoria", section: "Estoque e preços", href: "/admin/operacao/entradas", icon: Truck },
    { label: "Markup", section: "Estoque e preços", href: "/admin/operacao/markup", icon: Calculator },
    { label: "Impressão", section: "Estoque e preços", href: "/admin/operacao/impressao", icon: Printer },
    { label: "Transportadoras", href: "/admin/operacao/transportadoras", icon: Truck },
  ] },
  { label: "Financeiro e compras", icon: Wallet, items: [
    { label: "Contas a pagar e receber", href: "/admin/operacao/contas", icon: Wallet },
    { label: "Fornecedores", href: "/admin/operacao/fornecedores", icon: Truck },
    { label: "Pedidos de compra", href: "/admin/operacao/compras", icon: ClipboardList },
    { label: "Relatórios", href: "/admin/operacao/relatorios", icon: BarChart3 },
  ] },
  { label: "Loja online", icon: ShoppingBag, items: [
    { label: "Pedidos online", href: "/admin/pedidos", icon: ShoppingBag },
    { label: "Produtos e estoque", section: "Catálogo", href: "/admin/catalogo", icon: Package },
    { label: "Categorias da loja", section: "Catálogo", href: "/admin/catalogo/categorias", icon: ListTree },
    { label: "Promoções", section: "Descontos e ofertas", href: "/admin/catalogo/promocoes", icon: Percent },
    { label: "Cupons", section: "Descontos e ofertas", href: "/admin/catalogo/cupons", icon: TicketPercent },
    { label: "Regras de desconto", section: "Descontos e ofertas", href: "/admin/catalogo/regras", icon: SlidersHorizontal },
    { label: "Pagamento e entrega", href: "/admin/catalogo/configuracoes", icon: Truck },
  ] },
  { label: "Site institucional", icon: House, items: [
    { label: "Página inicial", section: "Apresentação", href: "/admin/home", icon: House },
    { label: "Banners", section: "Apresentação", href: "/admin/carrossel", icon: GalleryHorizontal },
    { label: "Marcas", section: "Apresentação", href: "/admin/marcas", icon: Tags },
    { label: "Categorias do site", section: "Apresentação", href: "/admin/categorias", icon: ListTree },
    { label: "Avaliações", section: "Informações ao cliente", href: "/admin/avaliacoes", icon: Star },
    { label: "Perguntas frequentes", section: "Informações ao cliente", href: "/admin/faq", icon: CircleHelp },
    { label: "Páginas legais", section: "Informações ao cliente", href: "/admin/paginas-legais", icon: FileText },
    { label: "Biblioteca de mídia", href: "/admin/midia", icon: ImageIcon },
  ] },
  { label: "Administração", icon: Settings, items: [
    { label: "Métricas do site", href: "/admin/metricas", icon: BarChart3 },
    { label: "Configurações do site", href: "/admin/configuracoes", icon: Settings },
    { label: "SEO", href: "/admin/seo", icon: Search },
    { label: "Equipe", href: "/admin/equipe", icon: Users },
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
