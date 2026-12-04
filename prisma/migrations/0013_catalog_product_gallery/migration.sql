ALTER TABLE "CatalogProduct"
  ADD COLUMN "galleryImageUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
