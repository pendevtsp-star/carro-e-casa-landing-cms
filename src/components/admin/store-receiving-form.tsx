"use client";

import { ClipboardCheck, FileUp } from "lucide-react";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { confirmGoodsReceipt, previewGoodsReceipt } from "@/app/admin/receiving-actions";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminSectionTitle } from "@/components/admin/admin-visual";
import { useAdminNotification } from "@/components/admin/toast";
import { CurrencyInput } from "@/components/catalog/currency-input";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/catalog";
import { sameReceivingUnit } from "@/lib/store-units";

type Product = { code: string; name: string; barcode: string | null; inventoryUnit: string };
type Invoice = NonNullable<Awaited<ReturnType<typeof previewGoodsReceipt>>["invoice"]>;
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4 });

function GoodsRow({ line, products, index }: { line: Invoice["lines"][number]; products: Product[]; index: number }) {
  const fromBarcode = line.barcode && products.find(product => product.barcode === line.barcode);
  const suggested = fromBarcode || products.find(product => product.code === line.code);
  const [code, setCode] = useState(suggested?.code ?? "");
  const [quantity, setQuantity] = useState(Number.isInteger(line.quantity) ? String(line.quantity) : "");
  const product = products.find(item => item.code === code);
  const conversion = Boolean(product && (!sameReceivingUnit(line.unit, product.inventoryUnit) || !Number.isInteger(line.quantity)));
  return <fieldset className="grid gap-3 rounded-xl border border-emerald-100 bg-white p-3">
    <legend className="px-1 text-sm font-bold text-emerald-950">{index + 1}. {line.name}</legend>
    <p className="text-sm text-stone-700">Código do fornecedor {line.code} · Na nota {number.format(line.quantity)} {line.unit} · {money(line.cost)} por {line.unit}</p>
    <div className="grid gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(9rem,1fr)_minmax(9rem,1fr)]">
      <label className="grid gap-1.5 text-sm font-semibold">
        Código no estoque
        <input name={"product-" + line.item} list="receiving-products" value={code} onChange={event => setCode(event.target.value)}
          required={Number(quantity) > 0} autoComplete="off" placeholder="Digite o código ou o nome"
          className="h-11 min-w-0 rounded-md border border-line bg-white px-3 font-normal" />
        {product && <span className="text-xs font-normal text-stone-700">{product.name} · {product.inventoryUnit}</span>}
      </label>
      <label className="grid gap-1.5 self-start text-sm font-semibold">
        {"Recebido" + (product ? " em " + product.inventoryUnit : "")}
        <input name={"quantity-" + line.item} type="number" min={0} max={conversion ? 1_000_000 : Math.min(line.quantity, 1_000_000)}
          step={1} required value={quantity} onChange={event => setQuantity(event.target.value)}
          className="h-11 min-w-0 rounded-md border border-line bg-white px-3 font-normal" />
      </label>
      {conversion && <CurrencyInput label={"Custo por " + product?.inventoryUnit} name={"cost-" + line.item} required={Number(quantity) > 0} />}
    </div>
    {conversion && <p className="text-xs text-stone-700">Confira a conversão para a unidade usada no seu estoque.</p>}
  </fieldset>;
}

export function StoreReceivingForm({ products, purchases, selected }: {
  products: Product[]; purchases: { id: string; label: string }[]; selected: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [pending, start] = useTransition();
  const notify = useAdminNotification();

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const xml = data.get("xml");
    if (!(xml instanceof File)) return;
    start(async () => {
      try {
        const response = await previewGoodsReceipt(data);
        if (response.error) notify(response.error, "error");
        if (response.invoice) { setFile(xml); setInvoice(response.invoice); }
      } catch { notify("Não foi possível ler o XML. Tente novamente.", "error"); }
    });
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    const data = new FormData(event.currentTarget);
    data.set("xml", file);
    start(async () => {
      try {
        const result = await confirmGoodsReceipt(data);
        if (result.error) notify(result.error, "error");
        if (result.saved) {
          notify("Entrada registrada e estoque atualizado.", "success");
          setInvoice(null);
          setFile(null);
          if (input.current) input.current.value = "";
        }
      } catch { notify("Não foi possível registrar a entrada. A nota pode ser conferida no histórico.", "error"); }
    });
  }

  return <section className={adminPanel}>
    <AdminSectionTitle icon={FileUp} tone="emerald">Carregar nota fiscal</AdminSectionTitle>
    <form onSubmit={preview} className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
        Arquivo XML da NF-e
        <input type="file" name="xml" ref={input} accept=".xml,text/xml,application/xml" required disabled={pending}
          onChange={() => { setFile(null); setInvoice(null); }} className="max-w-full rounded-lg border border-line bg-white p-2 font-normal" />
      </label>
      <Button type="submit" variant="secondary" disabled={pending}>{pending && !invoice ? "Lendo…" : "Conferir nota"}</Button>
    </form>
    {invoice && <form onSubmit={confirm} className="grid gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
      <div>
        <h3 className="text-lg font-bold">NF-e {invoice.number} · {invoice.supplier}</h3>
        <p className="text-sm text-stone-700">{invoice.lines.length} itens · Total da nota {money(invoice.total)}</p>
        <p className="mt-2 text-sm text-stone-700">Confira os produtos e quantidades. Use zero para o item que não chegou. O valor unitário da nota atualiza o custo de compra no markup. Cada nota pode ser registrada uma vez.</p>
      </div>
      {purchases.length > 0 && <label className="grid max-w-lg gap-1.5 text-sm font-semibold">
        Pedido de compra (opcional)
        <select name="purchaseId" defaultValue={selected} className="h-11 rounded-lg border border-line bg-white px-3 font-normal">
          <option value="">Entrada avulsa</option>
          {purchases.map(purchase => <option key={purchase.id} value={purchase.id}>{purchase.label}</option>)}
        </select>
      </label>}
      <datalist id="receiving-products">{products.map(product => <option key={product.code} value={product.code}>{product.name}</option>)}</datalist>
      {invoice.lines.map((line, index) => <GoodsRow key={invoice.key + "-" + line.item} line={line} products={products} index={index} />)}
      <Button type="submit" className="w-fit" disabled={pending}><ClipboardCheck className="size-4" aria-hidden />{pending ? "Registrando…" : "Confirmar entrada"}</Button>
    </form>}
  </section>;
}
