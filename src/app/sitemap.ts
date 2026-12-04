import type { MetadataRoute } from "next";

import { catalogEnabled } from "@/lib/catalog-data";

export const revalidate = 60;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const now = new Date();

  const pages = ["", "/faq", "/termos-de-uso", "/privacidade"];
  if (await catalogEnabled()) pages.push("/loja");
  return pages.map((path) => ({
    url: `${siteUrl}${path}`,
    lastModified: now,
    changeFrequency: path === "" ? "weekly" : "monthly",
    priority: path === "" ? 1 : 0.7,
  }));
}
