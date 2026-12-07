export const maxLabelProducts = 60;
export const maxPrintedLabels = 240;
export const maxLabelCopies = 10;

export function parseLabelBatch(input: { itens?: unknown; copias?: unknown; papel?: unknown }) {
  if (typeof input.itens !== "string" || input.itens.length > maxLabelProducts * 65) return null;
  const ids = [...new Set(input.itens.split(","))];
  if (!ids.length || ids.length > maxLabelProducts || ids.some(id => !/^[a-z0-9]{1,64}$/i.test(id))) return null;
  const copies = input.copias === undefined ? 1 : typeof input.copias === "string" && /^\d{1,2}$/.test(input.copias) ? Number(input.copias) : 0;
  if (copies < 1 || copies > maxLabelCopies || ids.length * copies > maxPrintedLabels) return null;
  if (input.papel !== undefined && input.papel !== "termica" && input.papel !== "a4") return null;
  return { ids, copies, paper: input.papel === "termica" ? "termica" : "a4" } as const;
}
