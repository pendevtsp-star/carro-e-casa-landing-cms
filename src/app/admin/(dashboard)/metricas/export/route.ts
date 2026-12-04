import { NextResponse } from "next/server";

import { requireCapability } from "@/lib/admin-auth";
import { getMetricsRange } from "@/lib/metrics-period";
import { formatMetricPageLabel } from "@/lib/metrics-summary";
import { prisma } from "@/lib/prisma";

function csvCell(value: unknown) {
  const text = value instanceof Date ? value.toISOString() : String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  await requireCapability("viewMetrics");
  const { searchParams } = new URL(request.url);
  const { start, end } = getMetricsRange({
    period: searchParams.get("period"), mes: searchParams.get("mes"), start: searchParams.get("start"), end: searchParams.get("end"),
  });
  const source = searchParams.get("source");

  const events = await prisma.analyticsEvent.findMany({
    where: {
      createdAt: { gte: start, lt: end },
      ...(searchParams.get("category") ? { eventCategory: searchParams.get("category") || undefined } : {}),
      ...(searchParams.get("event") ? { eventName: searchParams.get("event") || undefined } : {}),
      ...(searchParams.get("device") ? { deviceType: searchParams.get("device") || undefined } : {}),
      ...(source ? { utmSource: source === "__direct" ? null : source } : {}),
    },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      eventName: true,
      eventCategory: true,
      eventLabel: true,
      pagePath: true,
      targetUrl: true,
      referrer: true,
      utmSource: true,
      utmMedium: true,
      utmCampaign: true,
      utmContent: true,
      utmTerm: true,
      deviceType: true,
      browser: true,
      os: true,
    },
  });

  const header = [
    "data",
    "evento",
    "categoria",
    "detalhe",
    "pagina",
    "destino",
    "referencia",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
    "dispositivo",
    "navegador",
    "sistema",
  ];

  const rows = events.map((event) =>
    [
      event.createdAt,
      event.eventName,
      event.eventCategory,
      event.eventLabel,
      formatMetricPageLabel(event.pagePath),
      event.targetUrl,
      event.referrer,
      event.utmSource,
      event.utmMedium,
      event.utmCampaign,
      event.utmContent,
      event.utmTerm,
      event.deviceType,
      event.browser,
      event.os,
    ].map(csvCell).join(","),
  );

  const csv = [header.map(csvCell).join(","), ...rows].join("\n");
  const fileName = `metricas-carro-casa-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
