function csvCell(value: string | number | null) {
  const text = String(value ?? "");
  const escaped = typeof value === "string" && /^(?:\s*[=+\-@]|[\t\r\n])/.test(text) ? "'" + text : text;
  return '"' + escaped.replaceAll('"', '""') + '"';
}

export function adminCsv(filename: string, rows: (string | number | null)[][]) {
  return new Response("\uFEFF" + rows.map(row => row.map(csvCell).join(";")).join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="' + filename + '"',
      "Cache-Control": "private, no-store",
    },
  });
}
