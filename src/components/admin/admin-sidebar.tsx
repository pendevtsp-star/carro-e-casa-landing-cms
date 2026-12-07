"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronDown, LogOut } from "lucide-react";
import { usePathname } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { logoutAction } from "@/app/admin/actions";
import { adminNavigation, adminOverview, currentAdminNavigation, type NavItem } from "@/lib/admin-navigation";
import type { AdminAccess } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";

const navClass = "flex min-h-10 w-full min-w-0 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-white/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand";
const activeClass = "bg-brand/15 font-semibold text-brand hover:bg-brand/20";

function groupLinks(items: NavItem[]) {
  const buckets = new Map<string | NavItem, NavItem[]>();
  for (const item of items) {
    const key = item.section ?? item;
    const links = buckets.get(key);
    if (links) links.push(item);
    else buckets.set(key, [item]);
  }
  return [...buckets];
}

export function AdminSidebar({ access, onNavigate, controls }: { access: AdminAccess; onNavigate?: () => void; controls?: ReactNode }) {
  const pathname = usePathname();
  const sections = adminNavigation(access);
  const active = currentAdminNavigation(access, pathname);
  const navigationId = useId();
  const [choice, setChoice] = useState<{ pathname: string; group?: string; section?: string }>();
  const current = choice?.pathname === pathname ? choice : {
    pathname, group: active?.group ?? sections[0]?.label, section: active?.item.section,
  };

  function link(item: NavItem) {
    const { href, label, icon: Icon } = item;
    const selected = pathname === href || active?.item.href === href;
    return <li key={href}>
      <Link href={href} onNavigate={onNavigate} aria-current={selected ? (pathname === href ? "page" : "location") : undefined}
        className={cn(navClass, selected ? activeClass : "text-neutral-300")}>
        <Icon className="size-4 shrink-0" aria-hidden />{label}
      </Link>
    </li>;
  }

  return <div className="flex h-full min-h-0 flex-col bg-brand-dark text-white">
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-3.5">
      <Link href="/admin" onNavigate={onNavigate} className="flex min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-1 focus-visible:outline-2 focus-visible:outline-brand">
        <Image src="/brand/logo-carro-casa.jpg" alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg object-cover" />
        <span className="min-w-0 text-sm font-bold">Carro &amp; Casa</span>
      </Link>
      {controls}
    </div>
    <nav className="admin-sidebar-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-3 py-3.5" aria-label="Navegação do painel">
      <ul className="grid gap-1">{link(adminOverview)}</ul>
      <div className="mt-2 grid gap-1.5">{sections.map(({ label, icon: Icon, items }, index) => {
        const expanded = current.group === label;
        const groupId = navigationId + "-group-" + index;
        return <div key={label} className="border-t border-white/10 pt-1.5">
          <button type="button" aria-expanded={expanded} aria-controls={groupId}
            className={cn(navClass, "font-semibold", active?.group === label && "text-brand", expanded && "bg-white/6")}
            onClick={() => setChoice(expanded ? { pathname } : {
              pathname, group: label, section: active?.group === label ? active.item.section : undefined,
            })}>
            <Icon className="size-4 shrink-0 text-brand" aria-hidden />
            <span className="min-w-0 flex-1">{label}</span>
            <ChevronDown className={cn("size-4 shrink-0 text-neutral-300 motion-safe:transition-transform", expanded && "rotate-180")} aria-hidden />
          </button>
          <ul id={groupId} hidden={!expanded} className="mt-1 ml-3 space-y-0.5 border-l border-white/15 pl-2">
            {groupLinks(items).map(([section, links], subIndex) => {
              if (typeof section !== "string" || links.length === 1) return link(links[0]);
              const subExpanded = current.section === section;
              const subId = groupId + "-section-" + subIndex;
              return <li key={section}>
                <button type="button" aria-expanded={subExpanded} aria-controls={subId}
                  className={cn(navClass, "min-h-9 py-1.5 text-[13px]", active?.item.section === section ? "font-semibold text-brand" : "text-neutral-200")}
                  onClick={() => setChoice({ pathname, group: label, section: subExpanded ? undefined : section })}>
                  <span className="min-w-0 flex-1">{section}</span>
                  <ChevronDown className={cn("size-3.5 shrink-0 text-neutral-300 motion-safe:transition-transform", subExpanded && "rotate-180")} aria-hidden />
                </button>
                <ul id={subId} hidden={!subExpanded} className="ml-3 space-y-0.5 border-l border-brand/25 pl-2">{links.map(link)}</ul>
              </li>;
            })}
          </ul>
        </div>;
      })}</div>
    </nav>
    <form action={logoutAction} className="shrink-0 border-t border-white/10 px-3 py-2.5">
      <button type="submit" className={cn(navClass, "text-neutral-300")}><LogOut className="size-4 shrink-0" aria-hidden />Sair</button>
    </form>
  </div>;
}
