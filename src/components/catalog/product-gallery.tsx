"use client";

import { useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import { ProductPhoto } from "@/components/catalog/product-photo";
import { cn } from "@/lib/utils";

const iconButton = "inline-flex size-11 items-center justify-center rounded-lg border border-neutral-200 bg-white text-brand-dark shadow-sm hover:border-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark disabled:opacity-40";

export function ProductGallery({ photos, name, soldOut }: { photos: string[]; name: string; soldOut: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [selected, setSelected] = useState(0);
  const [open, setOpen] = useState(false);
  const image = photos[selected] ?? photos[0] ?? "";
  const alt = photos.length > 1 ? name + " — foto " + (selected + 1) : name;

  return (
    <div className="min-w-0 bg-neutral-100">
      <div className="relative aspect-[4/3] w-full md:min-h-[380px]">
        <ProductPhoto imageUrl={image} alt={alt} soldOut={soldOut} showDefaultCover fill sizes="(max-width: 768px) 100vw, 50vw" className="object-contain" priority={selected === 0} />
        {image && (
          <button type="button" aria-label="Ampliar foto" aria-haspopup="dialog" title="Ampliar foto"
            className={cn(iconButton, "absolute bottom-3 right-3")}
            onClick={() => {
              setOpen(true);
              dialog.current?.showModal();
            }}>
            <ZoomIn size={20} aria-hidden />
          </button>
        )}
      </div>
      {photos.length > 1 && (
        <div role="group" aria-label="Fotos do produto" className="flex flex-wrap justify-center gap-2 p-3">
          {photos.map((url, index) => (
            <button type="button" key={url} aria-label={"Ver foto " + (index + 1)} aria-pressed={selected === index}
              onClick={() => setSelected(index)} className={cn(
                "relative size-14 overflow-hidden rounded-lg border-2 bg-white hover:border-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-dark",
                selected === index ? "border-brand-dark" : "border-neutral-200",
              )}>
              <ProductPhoto imageUrl={url} alt="" fill sizes="56px" className="object-contain" />
            </button>
          ))}
        </div>
      )}
      <dialog ref={dialog} aria-labelledby={titleId} onClose={() => setOpen(false)}
        className="m-auto w-[calc(100%-1.5rem)] max-w-6xl rounded-2xl border border-neutral-200 bg-white p-3 text-brand-dark shadow-xl backdrop:bg-neutral-950/75 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id={titleId} className="font-bold">{name}</h2>
          <button type="button" autoFocus aria-label="Fechar foto ampliada" className={cn(iconButton, "shrink-0")} onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden />
          </button>
        </div>
        {open && <div className="relative h-[min(68dvh,760px)] overflow-hidden rounded-lg bg-neutral-100">
          <ProductPhoto imageUrl={image} alt={alt} showDefaultCover fill sizes="(max-width: 1152px) 100vw, 1152px" className="object-contain" loading="eager" />
        </div>}
        {photos.length > 1 && <div className="mt-3 flex items-center justify-center gap-3">
          <button type="button" className={iconButton} aria-label="Foto anterior" disabled={selected === 0} onClick={() => setSelected(selected - 1)}>
            <ChevronLeft size={20} aria-hidden />
          </button>
          <span aria-live="polite" className="text-sm">Foto {selected + 1} de {photos.length}</span>
          <button type="button" className={iconButton} aria-label="Próxima foto" disabled={selected === photos.length - 1} onClick={() => setSelected(selected + 1)}>
            <ChevronRight size={20} aria-hidden />
          </button>
        </div>}
      </dialog>
    </div>
  );
}
