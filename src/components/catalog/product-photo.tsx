
"use client";

import { useState } from "react";
import Image, { type ImageProps } from "next/image";
import { Package } from "lucide-react";
import { cn } from "@/lib/utils";

export function ProductPhoto({ imageUrl, className, alt, soldOut = false, showDefaultCover = false, ...props }:
  Omit<ImageProps, "src" | "onError"> & { imageUrl: string; soldOut?: boolean; showDefaultCover?: boolean }) {
  const [failedSource, setFailedSource] = useState<string>();
  const source = imageUrl.trim();
  const photoStyle = cn(className, soldOut && "opacity-50 grayscale");
  return (
    <>
      {source && source !== failedSource ? (
        <Image {...props} src={source} alt={alt} className={photoStyle} onError={() => setFailedSource(source)} />
      ) : showDefaultCover ? (
        <>
          <span className={cn(
            "grid place-items-center bg-[#f5f0e3]",
            props.fill ? "absolute inset-0" : className,
            soldOut && "opacity-50 grayscale",
          )}>
            <Image src="/brand/logo-carro-casa.jpg" alt="" width={128} height={128}
              className={cn("aspect-square rounded-full object-cover", props.fill ? "w-2/5 max-w-28" : "w-9")} />
          </span>
          {props.fill && <span className="sr-only">Foto indisponível</span>}
        </>
      ) : (
        <span aria-hidden="true" className={cn(
          "grid place-content-center justify-items-center gap-1 bg-[#f5f0e3] text-neutral-600",
          props.fill && "absolute inset-0", photoStyle,
        )}>
          <Package size={props.fill ? 34 : 23} strokeWidth={1.5} />
          {props.fill && <span className="text-xs font-semibold">Sem foto</span>}
        </span>
      )}
      {soldOut && <span className="absolute left-3 top-3 rounded-md bg-neutral-800 px-2.5 py-1 text-xs font-bold text-white">Esgotado</span>}
    </>
  );
}
