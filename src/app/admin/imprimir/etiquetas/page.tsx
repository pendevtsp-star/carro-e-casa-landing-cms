import { FormInput, FormSelect } from "@/components/admin/form-input";
import { ProductBarcode } from "@/components/admin/product-barcode";
import { StorePrintControls } from "@/components/admin/store-print-controls";
import { Notification } from "@/components/admin/toast";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { productLabel } from "@/lib/store-barcode";
import { maxLabelCopies, maxPrintedLabels, parseLabelBatch } from "@/lib/store-label-batch";
import { getStoreReceiptSettings } from "@/lib/store-receipts";

const back = "/admin/operacao/estoque";
const printPath = "/admin/imprimir/etiquetas";
const a4PageSize = 24;

export default async function BatchLabelsPage({ searchParams }: {
  searchParams: Promise<{ itens?: string; copias?: string; papel?: string }>;
}) {
  await requireCapability("manageStock");
  const query = await searchParams;
  const batch = parseLabelBatch(query);
  if (!batch) return <main className="mx-auto grid max-w-xl gap-3 p-5">
    <h1 className="text-xl font-bold">Etiquetas em lote</h1>
    <Notification message={"Revise a seleção ou divida o trabalho em lotes de até " + maxPrintedLabels + " etiquetas."} tone="warning" />
    <Button href={back} variant="secondary" className="w-fit">Voltar ao estoque</Button>
  </main>;

  const thermal = batch.paper === "termica";
  const [products, settings] = await Promise.all([
    prisma.catalogProduct.findMany({
      where: { id: { in: batch.ids }, archivedAt: null, isKit: false },
      select: { id: true, name: true, code: true, barcode: true }, orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    getStoreReceiptSettings(),
  ]);
  const labels = (await Promise.all(products.map(productLabel))).filter(label => label !== null);
  const missing = batch.ids.length - labels.length;
  const sheets = labels.flatMap(label => Array.from({ length: batch.copies }, (_, copy) => ({ label, key: label.id + "-" + copy })));
  const pages = thermal ? [sheets] : Array.from({ length: Math.ceil(sheets.length / a4PageSize) }, (_, page) => sheets.slice(page * a4PageSize, (page + 1) * a4PageSize));
  return <main className="min-h-screen bg-stone-100 p-4 print:min-h-0 print:bg-white print:p-0">
    <style>{thermal ? "@page{size:auto;margin:0}" : "@page{size:A4;margin:10mm}"}</style>
    <div className="mx-auto mb-4 grid max-w-2xl gap-3 rounded-xl border border-sky-200 bg-white p-4 print:hidden">
      <h1 className="text-xl font-bold">Etiquetas em lote</h1>
      <p className="text-sm text-stone-700">{labels.length} produtos · {sheets.length} etiquetas</p>
      <Notification message={missing > 0 ? missing + (missing === 1 ? " produto ficou de fora por estar indisponível ou ter código inválido." : " produtos ficaram de fora por estarem indisponíveis ou terem códigos inválidos.") : null} tone="warning" />
      <form action={printPath} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="itens" value={batch.ids.join(",")} />
        <FormSelect label="Papel" name="papel" defaultValue={batch.paper} options={[
          { value: "a4", label: "Folha A4" }, { value: "termica", label: "Bobina de " + settings.paperWidth + " mm" },
        ]} />
        <FormInput label="Cópias por produto" name="copias" type="number" min={1}
          max={Math.min(maxLabelCopies, Math.floor(maxPrintedLabels / batch.ids.length))} defaultValue={batch.copies} required />
        <Button type="submit" variant="secondary">Atualizar prévia</Button>
      </form>
    </div>
    {labels.length ? <StorePrintControls back={back} thermal={thermal} /> : <Button href={back} variant="secondary">Voltar ao estoque</Button>}
    <div className="mx-auto max-w-full text-black" style={{ width: thermal ? (settings.paperWidth === 58 ? "52mm" : "72mm") : "190mm" }}>
      {pages.map((labelsOnPage, page) => <section key={page}
        className={(thermal ? "grid gap-1" : "grid gap-1 sm:grid-cols-3 print:grid-cols-3 print:gap-[2mm] print:break-after-page print:last:break-after-auto") + " bg-white"}>
        {labelsOnPage.map(({ key, label }) => <article key={key} data-print-label
          className="grid min-h-[28mm] min-w-0 content-center rounded border border-dashed border-stone-400 px-2 py-1.5 print:break-inside-avoid print:rounded-none">
          <ProductBarcode label={label} />
        </article>)}
      </section>)}
    </div>
  </main>;
}
