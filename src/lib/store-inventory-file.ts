import { createHash } from "node:crypto";
import { maxPhysicalStock, StoreError } from "@/lib/store-stock";

export const maxInventoryRows = 2_000;
export const maxInventoryFileBytes = 512 * 1024;

const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();

function readCsv(text: string, delimiter: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && text[index + 1] === "\n") index++;
      rows.push([...row, field.trim()]);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (quoted) throw new StoreError("Há aspas abertas na planilha. Revise o arquivo CSV.");
  rows.push([...row, field.trim()]);
  return rows;
}

export function readInventoryFile(text: string) {
  const amountLabels = ["quantidade", "quant.", "quantidade em estoque", "saldo", "saldo fisico", "estoque total", "estoque"];
  const codeLabels = ["codigo", "codigo do produto", "referencia interna", "codigo de barras"];
  const nameLabels = ["produto", "nome do produto", "nome", "discriminacao"];
  const header = text.split(/\r?\n/).find(line => amountLabels.some(label =>
    normalize(line.replaceAll('"', "")).split(/[;,\t]/).map(value => value.trim()).includes(label),
  ));
  if (!header) throw new StoreError("Inclua as colunas Código e Quantidade e salve a planilha como CSV.");
  const delimiter = header.includes(";") ? ";" : header.includes("\t") ? "\t" : ",";
  const rows = readCsv(text.replace(/^\uFEFF/, ""), delimiter);
  const headerIndex = rows.findIndex(row => row.some(value => amountLabels.includes(normalize(value))));
  if (headerIndex < 0) throw new StoreError("Não foi possível ler o cabeçalho da planilha.");
  const headers = rows[headerIndex].map(normalize);
  const amount = headers.findIndex(value => amountLabels.includes(value));
  const codes = codeLabels.map(label => headers.indexOf(label)).filter(index => index >= 0);
  const product = headers.findIndex(value => nameLabels.includes(value));
  const taxCode = headers.indexOf("class.fiscal");
  const unit = headers.indexOf("un");
  const inventoryBook = taxCode >= 0 && unit >= 0 && product >= 0;
  if (!codes.length && !inventoryBook) {
    throw new StoreError("Inclua a coluna Código, Referência interna ou Código de barras no CSV.");
  }

  const result = rows.slice(headerIndex + 1).flatMap((row, index) => {
    if (row.every(value => !value) || (inventoryBook && normalize(row[0]) === "valor total")) return [];
    const name = row[product] || "";
    const identifiers = codes.map(column => row[column]?.toUpperCase()).filter(Boolean);
    if (inventoryBook && !identifiers.length && row[taxCode] && row[unit] && name) {
      // The original catalog import used the book's fiscal class, normalized name and unit as its identifier.
      const key = [row[taxCode], normalize(name.replace(/\s+/g, " ")), row[unit]].join("|");
      identifiers.push("INV-" + createHash("sha256").update(key).digest("hex").slice(0, 16).toUpperCase());
    }
    const rawAmount = row[amount] ?? "";
    const quantity = /^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,0{1,3})?$/.test(rawAmount)
      ? Number(rawAmount.split(",")[0].replaceAll(".", "")) : NaN;
    return [{
      line: headerIndex + index + 2, identifiers, label: name.slice(0, 160) || identifiers[0] || "",
      quantity: Number.isInteger(quantity) && quantity <= maxPhysicalStock ? quantity : null,
    }];
  });
  if (!result.length) throw new StoreError("A planilha está vazia.");
  if (result.length > maxInventoryRows) throw new StoreError("Divida a planilha em arquivos de até 2.000 produtos.");
  return result;
}
