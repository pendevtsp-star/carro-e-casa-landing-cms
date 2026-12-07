"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, Pin, X } from "lucide-react";
import { useRef, useState } from "react";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { adminNavigation, currentAdminNavigation } from "@/lib/admin-navigation";
import { additionalAdminRoles, normalizeAdminRole, roleLabels, type AdminAccess } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";

export function AdminLayout({ children, access, name }: { children: React.ReactNode; access: AdminAccess; name: string }) {
  const [pinned, setPinned] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menu = useRef<HTMLDialogElement>(null);

  function openMenu() {
    if (menu.current?.open) return;
    menu.current?.showModal();
    setDrawerOpen(true);
  }

  function closeMenu() { menu.current?.close(); }
  const pathname = usePathname();
  const active = currentAdminNavigation(access, pathname);
  const storeNav = active?.group === "Loja online" ? adminNavigation(access).find(group => group.label === active.group) : undefined;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("").toLocaleUpperCase("pt-BR");
  const profiles = [normalizeAdminRole(access.role), ...additionalAdminRoles(access.role, access.extraRoles)].map(role => roleLabels[role]).join(" · ");
  const toggleStyle = "grid size-10 shrink-0 place-items-center rounded-lg border border-neutral-200 bg-white text-brand-dark hover:bg-neutral-100 focus-visible:outline-2";

  return (
    <div data-admin-panel className="min-h-dvh bg-[#f6f3eb] text-brand-dark lg:grid lg:grid-cols-[auto_minmax(0,1fr)]">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2">
        Ir para o conteúdo
      </a>
      {pinned && <aside id="admin-desktop-menu" className="max-lg:hidden lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:self-start">
        <AdminSidebar access={access} />
      </aside>}
      <dialog ref={menu} id="admin-drawer-menu" data-admin-menu aria-label="Menu do painel" onClose={() => setDrawerOpen(false)}
        onClick={event => {
          if (event.target === event.currentTarget || (event.target instanceof HTMLElement && event.target.hasAttribute("data-admin-menu-backdrop"))) closeMenu();
        }}
        className="fixed inset-0 m-0 h-dvh w-dvw max-h-none max-w-none overflow-hidden bg-transparent p-0 text-white backdrop:bg-black/55">
        <div data-admin-menu-backdrop className="absolute inset-0" aria-hidden="true" />
        <div className="relative h-full w-80 max-w-[calc(100%-2rem)] overflow-hidden bg-brand-dark shadow-2xl">
          <AdminSidebar access={access} onNavigate={closeMenu} controls={<div className="flex shrink-0 gap-1.5">
            <button type="button" aria-label="Fixar menu lateral" title="Fixar menu lateral"
              className="hidden size-9 place-items-center rounded-lg border border-white/20 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-brand lg:grid"
              onClick={() => { setPinned(true); closeMenu(); }}><Pin className="size-4" aria-hidden /></button>
            <button type="button" autoFocus aria-label="Fechar menu"
              className="grid size-9 place-items-center rounded-lg border border-white/20 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-brand"
              onClick={closeMenu}><X className="size-4" aria-hidden /></button>
          </div>} />
        </div>
      </dialog>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button type="button" aria-label="Abrir menu" aria-haspopup="dialog" aria-controls="admin-drawer-menu" aria-expanded={drawerOpen}
              className={toggleStyle + " lg:hidden"} onClick={openMenu}>
              <Menu className="size-5" aria-hidden />
            </button>
            <button type="button" aria-expanded={pinned || drawerOpen} aria-controls={pinned ? "admin-desktop-menu" : "admin-drawer-menu"}
              aria-haspopup={pinned ? undefined : "dialog"} aria-label={pinned ? "Recolher menu" : "Abrir menu"} title={pinned ? "Recolher menu" : "Abrir menu"}
              className={toggleStyle + " max-lg:hidden"} onClick={() => pinned ? setPinned(false) : openMenu()}>
              {pinned ? <PanelLeftClose className="size-5" aria-hidden /> : <PanelLeftOpen className="size-5" aria-hidden />}
            </button>
            <nav aria-label="Localização no painel" className="flex min-w-0 items-center gap-2 text-sm">
              {active ? <>
                <Link href="/admin" className="hidden shrink-0 rounded-lg px-2 py-1.5 text-stone-700 hover:bg-brand/15 focus-visible:outline-2 sm:inline">Visão geral</Link>
                <ChevronRight className="hidden size-3.5 shrink-0 text-stone-400 sm:inline" aria-hidden />
                <span className="inline-flex min-w-0 items-center gap-2 rounded-lg bg-brand/15 px-2 py-1.5 font-semibold" title={active.item.label}>
                  <active.item.icon className="hidden size-4 shrink-0 sm:block" aria-hidden />
                  <span className="truncate">{active.item.label}</span>
                </span>
              </> : <span className="truncate font-semibold">Visão geral</span>}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden max-w-40 text-right sm:block">
              <p className="truncate text-sm font-semibold" title={name}>{name}</p>
              <p className="truncate text-xs text-stone-600" title={profiles}>{profiles}</p>
            </div>
            <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-brand/25 text-xs font-bold">{initials}</span>
          </div>
        </header>
        <main id="admin-main" tabIndex={-1} className="min-w-0 scroll-mt-16 px-4 py-6 focus:outline-none sm:p-8">
          {storeNav && (
            <nav className="mx-auto mb-4 flex max-w-7xl items-center gap-1.5 overflow-x-auto rounded-xl border border-line bg-white p-2 sm:mb-5 sm:flex-wrap"
              aria-label="Atalhos da loja">
              {storeNav.items.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} aria-current={active?.item.href === href ? (pathname === href ? "page" : "location") : undefined}
                  className={cn("inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2",
                    active?.item.href === href ? "bg-brand text-brand-dark" : "text-stone-700 hover:bg-brand/15")}>
                  <Icon className="size-4 shrink-0" aria-hidden />{label}
                </Link>
              ))}
            </nav>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
