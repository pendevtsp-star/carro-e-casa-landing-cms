import { mkdir, writeFile } from "node:fs/promises";
import { nanoid } from "nanoid";

import { prisma } from "@/lib/prisma";
import { getUploadRoot } from "@/lib/uploads";
import { emptyToNull } from "@/lib/utils";

export async function saveImageFromForm(file: FormDataEntryValue | null, altText?: string | null) {
  if (!(file instanceof File) || file.size === 0) {
    return null;
  }

  const maxMb = Number(process.env.MAX_UPLOAD_MB || 5);
  const maxBytes = maxMb * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`A imagem deve ter até ${maxMb} MB.`);
  }

  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
  if (!allowedTypes.has(file.type)) {
    throw new Error("Use JPG, PNG, WebP ou AVIF.");
  }

  const uploadRoot = getUploadRoot();
  await mkdir(uploadRoot, { recursive: true });

  const extension =
    file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : file.type === "image/avif"
          ? "avif"
          : "jpg";
  const fileName = `${Date.now()}-${nanoid(10)}.${extension}`;
  const absolutePath = `${uploadRoot}/${fileName}`;
  const inputBuffer = Buffer.from(await file.arrayBuffer());
  const sharp = (await import("sharp")).default;
  const maxDimension = 6000;
  const image = sharp(inputBuffer, { limitInputPixels: maxDimension * maxDimension });
  const metadata = await image.metadata();

  if (!metadata.width || !metadata.height) {
    throw new Error("A imagem enviada é inválida.");
  }

  if (metadata.width > maxDimension || metadata.height > maxDimension) {
    throw new Error(`A imagem deve ter no máximo ${maxDimension}px em largura e altura.`);
  }

  const sanitizedBuffer =
    extension === "png"
      ? await image.rotate().png().toBuffer()
      : extension === "webp"
        ? await image.rotate().webp({ quality: 92 }).toBuffer()
        : extension === "avif"
          ? await image.rotate().avif({ quality: 65 }).toBuffer()
          : await image.rotate().jpeg({ quality: 92 }).toBuffer();

  await writeFile(absolutePath, sanitizedBuffer);

  const asset = await prisma.mediaAsset.create({
    data: {
      originalName: file.name,
      fileName,
      url: `/media/${fileName}`,
      mimeType: file.type,
      size: sanitizedBuffer.byteLength,
      width: metadata.width,
      height: metadata.height,
      altText: emptyToNull(altText ?? null),
    },
  });

  return asset.url;
}
