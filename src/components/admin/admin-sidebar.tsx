"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronDown, LogOut } from "lucide-react";
import { usePathname } from "next/navigation";
import { logoutAction } from "@/app/admin/actions";
import { adminNavigation, adminOverview, currentAdminNavigation } from "@/lib/admin-navigation";
import type { AdminAccess } from "@/lib/admin-permissions";
import { cn } from "@/lib/utils";

export function AdminSidebar({ access, onNavigate }: { access: AdminAccess; onNavigate?: () => void }) {
  const pathname = usePathname();
  const sections = adminNavigation(access);
  const active = currentAdminNavigation(access, pathname);
  const openGroup = active?.group ?? sections[0]?.label;
  const navClass = "flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium outline-offset-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-brand";
  const activeClass = "bg-brand/15 font-semibold text-brand hover:bg-brand/20";
  const OverviewIcon = adminOverview.icon;

  return (
    <div className="flex min-h-full flex-col gap-5 bg-brand-dark px-3 py-4 text-white">
      <Link href="/admin" onNavigate={onNavigate} className="flex items-center gap-3 rounded-lg px-2 py-1 focus-visible:outline-2">
        <Image src="/brand/logo-carro-casa.jpg" alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg object-cover" />
        <span className="text-base font-bold">Carro &amp; Casa</span>
      </Link>
      <nav className="grid gap-3" aria-label="Navegação do painel">
        <Link href={adminOverview.href} onNavigate={onNavigate} aria-current={pathname === adminOverview.href ? "page" : undefined}
          className={cn(navClass, pathname === adminOverview.href ? activeClass : "text-neutral-200")}>
          <OverviewIcon className="size-4 shrink-0" aria-hidden />{adminOverview.label}
        </Link>
        {sections.map(({ label, icon: Icon, items }) => (
          <details key={label + (openGroup === label ? "-current" : "")} open={openGroup === label} className="group border-t border-white/10 pt-2">
            <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2.5 rounded-lg px-3 text-sm font-semibold hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
              <Icon className="size-4 shrink-0 text-brand" aria-hidden />
              <span className="flex-1">{label}</span>
              <ChevronDown className="size-4 shrink-0 text-neutral-300 group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="mt-1 grid gap-0.5 border-l border-white/15 pl-2 ml-4">
              {items.map(({ label, href, icon: ItemIcon }) => (
                <li key={href}>
                  <Link href={href} onNavigate={onNavigate} aria-current={active?.item.href === href ? (pathname === href ? "page" : "location") : undefined}
                    className={cn(navClass, active?.item.href === href ? activeClass : "text-neutral-300")}>
                    <ItemIcon className="size-4 shrink-0" aria-hidden />{label}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </nav>
      <form action={logoutAction} className="mt-auto border-t border-white/10 pt-2">
        <button type="submit" className={cn(navClass, "w-full text-neutral-300")}>
          <LogOut className="size-4 shrink-0" aria-hidden />Sair
        </button>
      </form>
    </div>
  );
}
