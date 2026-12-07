import { SaxesParser } from "saxes";
import { StoreError } from "@/lib/store-stock";

const ns = "http://www.portalfiscal.inf.br/nfe";
export const maxInvoiceSize = 4 * 1024 * 1024;
export const maxInvoiceLines = 990;
export const maxUnitCost = 99_999_999;

export function parseGoodsInvoice(xml: string) {
  if (Buffer.byteLength(xml, "utf8") > maxInvoiceSize) throw new StoreError("Escolha um XML de até 4 MB.");
  const fail = () => { throw new StoreError("O arquivo não contém uma NF-e de mercadorias válida para conferência."); };
  const money = (raw: string | undefined, max: number) => {
    if (!raw || !/^\d{1,12}(\.\d{1,10})?$/.test(raw)) return fail();
    const [whole, decimals = ""] = raw.split(".");
    const cents = Number(whole) * 100 + Number(decimals.padEnd(3, "0").slice(0, 2)) + (Number(decimals[2] ?? 0) >= 5 ? 1 : 0);
    if (cents > max) return fail();
    return cents;
  };

  const fields: Record<string, string> = {};
  const fieldsAllowed = new Set(["ide/mod", "ide/nNF", "emit/xNome", "emit/CNPJ", "emit/CPF", "total/ICMSTot/vNF"]);
  const productFields = new Set(["cProd", "cEAN", "xProd", "uCom", "qCom", "vUnCom"]);
  const stack: string[] = [];
  const rows: { number: number; values: Record<string, string> }[] = [];
  let key = "";
  let processed = false;
  let protocolNumber = "";
  let protocolStatus = "";
  const parser = new SaxesParser({ xmlns: true });
  parser.on("doctype", fail);
  parser.on("error", fail);
  parser.on("opentag", tag => {
    stack.push(tag.uri === ns ? tag.local : "");
    if (stack.length > 40) fail();
    const path = stack.join("/");
    if (path === "nfeProc") processed = true;
    const internal = path.replace(/^nfeProc\//, "");
    if (internal === "NFe/infNFe") {
      const id = tag.attributes.Id?.value;
      if (key || !id || !/^NFe[A-Z0-9]{44}$/.test(id)) return fail();
      key = id.slice(3);
    }
    if (internal === "NFe/infNFe/det") {
      const raw = tag.attributes.nItem?.value ?? "";
      if (!/^[1-9]\d{0,2}$/.test(raw) || rows.length >= maxInvoiceLines) return fail();
      rows.push({ number: Number(raw), values: {} });
    }
  });
  parser.on("closetag", () => { stack.pop(); });
  function text(value: string) {
    const path = stack.join("/");
    if (path === "nfeProc/protNFe/infProt/chNFe") protocolNumber += value;
    if (path === "nfeProc/protNFe/infProt/cStat") protocolStatus += value;
    const internal = path.replace(/^(nfeProc\/)?NFe\/infNFe\//, "");
    if (fieldsAllowed.has(internal)) fields[internal] = (fields[internal] ?? "") + value;
    const row = rows.at(-1);
    if (row && internal.startsWith("det/prod/")) {
      const name = internal.slice("det/prod/".length);
      if (productFields.has(name)) row.values[name] = (row.values[name] ?? "") + value;
    }
  }
  parser.on("text", text);
  parser.on("cdata", text);
  parser.write(xml).close();
  if (processed && (protocolNumber.trim() !== key || !["100", "150"].includes(protocolStatus.trim()))) {
    throw new StoreError("O protocolo do XML não registra a autorização desta nota.");
  }
  const number = fields["ide/nNF"]?.trim();
  const supplier = fields["emit/xNome"]?.trim();
  const taxId = (fields["emit/CNPJ"] ?? fields["emit/CPF"])?.trim() || null;
  if (!key || fields["ide/mod"]?.trim() !== "55" || !number || !/^\d{1,9}$/.test(number) || !supplier || supplier.length > 120
    || !rows.length || new Set(rows.map(row => row.number)).size !== rows.length
    || (taxId && !/^[A-Z0-9]{11,14}$/.test(taxId))) return fail();

  return {
    key, number, supplier, taxId, total: money(fields["total/ICMSTot/vNF"]?.trim(), 2_147_483_647),
    lines: rows.map(({ number: item, values }) => {
      const code = values.cProd?.trim();
      const name = values.xProd?.trim();
      const unit = values.uCom?.trim();
      const rawQuantity = values.qCom?.trim() ?? "";
      const barcode = values.cEAN?.trim() ?? "";
      if (!code || code.length > 60 || !name || name.length > 120 || !unit || unit.length > 6
        || !/^\d{1,11}(\.\d{1,4})?$/.test(rawQuantity) || Number(rawQuantity) <= 0) return fail();
      return { item, code, name, unit, quantity: Number(rawQuantity), barcode: /^(\d{8}|\d{12,14})$/.test(barcode) ? barcode : null,
        cost: money(values.vUnCom?.trim(), maxUnitCost) };
    }),
  };
}
