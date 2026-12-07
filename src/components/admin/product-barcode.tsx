import Image from "next/image";

export type ProductLabel = { id: string; name: string; code: string; src: string };

export function ProductBarcode({ label }: { label: ProductLabel }) {
  return <>
    <p className="line-clamp-2 break-words text-center text-xs leading-tight font-semibold">{label.name}</p>
    <Image unoptimized src={label.src} alt={"Código de barras " + label.code} width={480} height={90}
      className="mx-auto mt-1.5 h-auto max-h-[13mm] max-w-full object-contain" />
    <p className="mt-0.5 break-all text-center text-xs leading-tight">{label.code}</p>
  </>;
}
