import Image from "next/image";

import { AdminPage } from "@/components/admin/admin-page";
import { ImageUpload } from "@/components/admin/image-upload";
import { CopyText } from "@/components/catalog/copy-text";
import { Card } from "@/components/ui/card";
import { requireCapability } from "@/lib/admin-auth";
import { getMediaAssets } from "@/lib/content";

type PageProps = {
  searchParams: Promise<{ saved?: string }>;
};

export default async function MidiaPage({ searchParams }: PageProps) {
  await requireCapability("manageMedia");
  const [params, assets] = await Promise.all([searchParams, getMediaAssets()]);

  return (
    <AdminPage
      title="Biblioteca de mídia"
      description="Envie imagens e copie o endereço para reutilizar no site e no catálogo."
      saved={params.saved === "1"}
    >
      <ImageUpload />
      {assets.length > 0 && <h2 className="text-lg font-bold">Imagens da biblioteca</h2>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {assets.map((asset) => (
          <Card key={asset.id} className="min-w-0 overflow-hidden rounded-xl shadow-sm">
            <div className="relative aspect-[16/10] bg-brand-dark/5">
              <Image
                src={asset.url}
                alt={asset.altText || asset.originalName}
                fill
                sizes="360px"
                className="object-cover"
              />
            </div>
            <div className="grid gap-2 p-4">
              <p className="truncate text-sm font-semibold text-brand-dark">{asset.originalName}</p>
              <code className="break-all rounded-md bg-stone-100 px-2 py-1 text-xs text-stone-700">
                {asset.url}
              </code>
              <p className="text-xs text-stone-600 tabular-nums">
                {asset.width || "?"}x{asset.height || "?"} · {Math.round(asset.size / 1024)} KB
              </p>
              <CopyText notification label="Copiar URL" value={asset.url} />
            </div>
          </Card>
        ))}
      </div>
    </AdminPage>
  );
}
