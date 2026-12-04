import { prisma } from "@/lib/prisma";

export type CatalogPhotos = { cover: string; gallery: string[] };

export async function removeCatalogPhotos(id: string, expected: CatalogPhotos, selected: string[]) {
  const photos = [expected.cover, ...expected.gallery].filter(Boolean);
  if (!selected.length || selected.some(url => !photos.includes(url))) return false;
  const removed = new Set(selected);
  const [imageUrl = "", ...galleryImageUrls] = [...new Set(photos.filter(url => !removed.has(url)))];
  const updated = await prisma.catalogProduct.updateMany({
    where: { id, archivedAt: null, imageUrl: expected.cover, galleryImageUrls: { equals: expected.gallery } },
    data: { imageUrl, galleryImageUrls },
  });
  return updated.count > 0;
}
