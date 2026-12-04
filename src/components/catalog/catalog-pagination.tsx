import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const controlClass = "inline-flex h-9 min-w-7 items-center justify-center gap-1 rounded-lg border px-1 font-semibold sm:h-10 sm:min-w-10 sm:px-2";
const linkClass = "border-neutral-200 bg-white text-brand-dark hover:border-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark";

export function CatalogPagination({ page, pages, path, query, position }: {
  page: number;
  pages: number;
  path: string;
  query: Record<string, string>;
  position?: "top" | "bottom";
}) {
  if (pages < 2) return null;

  const visibleCount = Math.min(pages, 5);
  const firstPage = Math.min(Math.max(page - 2, 1), pages - visibleCount + 1);
  const pageNumbers = Array.from({ length: visibleCount }, (_, index) => firstPage + index);
  const anchor = position ? "#paginacao-catalogo" : "";
  const url = (number: number) => path + "?" + new URLSearchParams({ ...query, pagina: String(number) }) + anchor;
  const directionLink = (target: number, label: string, icon: ReactNode, text = label) => {
    const content = <>{icon}<span className="sr-only sm:not-sr-only">{text}</span></>;
    return target < 1 || target > pages || target === page
      ? <span role="link" aria-disabled="true" aria-label={label} title={label} className={cn(controlClass, "border-neutral-200 bg-neutral-100 text-neutral-500")}>{content}</span>
      : <Link href={url(target)} aria-label={label} title={label} className={cn(controlClass, linkClass)}>{content}</Link>;
  };

  return (
    <nav id={position === "top" ? "paginacao-catalogo" : undefined}
      aria-label={position === "top" ? "Páginas de produtos, acima da lista" : position === "bottom" ? "Páginas de produtos, abaixo da lista" : "Páginas de produtos"}
      className="flex scroll-mt-24 flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm sm:justify-between">
      <div className="flex flex-wrap items-center justify-center gap-[3px] sm:gap-2">
        {directionLink(1, "Primeira página", <ChevronsLeft size={16} aria-hidden />, "Primeira")}
        {directionLink(page - 1, "Anterior", <ChevronLeft size={16} aria-hidden />)}
        {pageNumbers.map(number => (
          <Link key={number} href={url(number)} aria-label={"Página " + number} aria-current={number === page ? "page" : undefined}
            className={cn(controlClass, linkClass, number === page && "border-brand bg-brand font-bold hover:border-brand-dark")}>
            {number}
          </Link>
        ))}
        {directionLink(page + 1, "Próxima", <ChevronRight size={16} aria-hidden className="order-last" />)}
        {directionLink(pages, "Última página", <ChevronsRight size={16} aria-hidden className="order-last" />, "Última")}
      </div>
      <span className="text-neutral-600">Página {page} de {pages}</span>
    </nav>
  );
}
