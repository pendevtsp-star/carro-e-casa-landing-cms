"use client";

import { ChevronLeft, ChevronRight, FileUp, RotateCcw } from "lucide-react";
import { useActionState, useState, useTransition, type FormEvent } from "react";
import { applyStockFileAction, countStockAction, previewStockFileAction } from "@/app/admin/store-actions";
import { adminAction, adminPanel } from "@/components/admin/admin-controls";
import { Notification } from "@/components/admin/toast";
import { AdminBadge, adminTones } from "@/components/admin/admin-visual";
import { cn } from "@/lib/utils";
import { FormInput } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";

export function PhysicalCountForm({ product }: { product: { id: string; physicalStock: number | null } }) {
  const [state, action, pending] = useActionState(countStockAction, {});
  return <details className="rounded-lg border border-sky-200 bg-white open:bg-sky-50/70">
    <summary className={cn(adminAction, "w-full cursor-pointer border-0 bg-sky-50 text-sky-950 hover:bg-sky-100")}>{product.physicalStock === null ? "Conferir saldo" : "Ajustar saldo"}</summary>
    <form action={action} className="grid min-w-52 gap-2 p-2.5">
      <input type="hidden" name="id" value={product.id} />
      <input type="hidden" name="expected" value={product.physicalStock ?? "null"} />
      <FormInput name="quantity" label="Quantidade contada" type="number" min={0} max={1_000_000} step={1}
        defaultValue={product.physicalStock ?? ""} required />
      <FormInput name="reason" label="Motivo" defaultValue="Conferência física" maxLength={160} minLength={2} required />
      <Notification message={state.error} tone="error" trigger={state} />
      <Notification message={state.saved ? "Saldo salvo." : null} tone="success" trigger={state} />
      <Button type="submit" disabled={pending}>{pending ? "Salvando…" : "Salvar saldo"}</Button>
    </form>
  </details>;
}

type Preview = Awaited<ReturnType<typeof previewStockFileAction>>;
const perPage = 30;
type Row = Preview["rows"][number];

function canApply(row: Row) {
  return Boolean(!row.error && row.item && row.quantity !== null && row.item.expected !== row.quantity);
}

export function StoreStockImport() {
  const [rows, setRows] = useState<Preview["rows"]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(0);
  const [page, setPage] = useState(1);
  const [pending, startTransition] = useTransition();
  const valid = rows.filter(canApply);
  const pages = Math.ceil(rows.length / perPage);

  async function openFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("planilha");
    if (!(file instanceof File) || !file.size) {
      setError("Escolha a planilha CSV.");
      return;
    }
    if (file.size > 512 * 1024) {
      setError("Escolha um arquivo CSV de até 512 KB.");
      return;
    }
    setSaved(0);
    setError(undefined);
    setRows([]);
    setSelected(new Set());
    setPage(1);
    startTransition(async () => {
      try {
        const bytes = await file.arrayBuffer();
        let text;
        try {
          text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        } catch {
          text = new TextDecoder("windows-1252").decode(bytes);
        }
        const result = await previewStockFileAction(text);
        setRows(result.rows);
        setError(result.error);
      } catch {
        setError("Não foi possível ler a planilha. Tente novamente.");
      }
    });
  }

  function apply() {
    setError(undefined);
    startTransition(async () => {
      try {
        const updates = valid.filter(row => selected.has(row.line)).map(row => ({
          id: row.item!.id, expected: row.item!.expected, quantity: row.quantity!,
        }));
        const result = await applyStockFileAction(updates);
        if (result.error) setError(result.error);
        else {
          setSaved(updates.length);
          setRows([]);
          setSelected(new Set());
        }
      } catch {
        setError("Não foi possível salvar a conferência. Tente novamente.");
      }
    });
  }

  return <details className={cn(adminPanel, adminTones.sky.surface, "[&[open]>summary]:mb-4")}>
    <summary className="flex cursor-pointer list-none items-center gap-2 text-base font-bold [&::-webkit-details-marker]:hidden">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-700 text-white"><FileUp className="size-4" aria-hidden /></span> Conferir pela planilha
    </summary>
    <div className="grid gap-4">
      <p className="text-sm text-stone-700">Use um CSV com Código e Quantidade ou o Livro de Inventário do Hiper. Você confere os produtos antes de salvar o saldo físico.</p>
      <form onSubmit={openFile} className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-0 gap-1 text-sm font-semibold">
          Planilha CSV
          <input name="planilha" type="file" accept=".csv,text/csv" required
            className="max-w-full rounded-lg border border-dashed border-line bg-stone-50 p-2 text-sm file:mr-2 file:rounded-md file:border-0 file:bg-amber-100 file:px-2 file:py-1" />
        </label>
        <Button type="submit" variant="secondary" disabled={pending}>Ver conferência</Button>
      </form>
      <Notification message={error} tone="error" />
      <Notification message={saved > 0 ? saved + (saved === 1 ? " saldo atualizado." : " saldos atualizados.") : null} tone="success" />
      {rows.length > 0 && <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-700">{rows.length} linhas · {valid.length} diferenças · {rows.filter(row => row.error).length} para revisar</p>
          <button type="button" className={adminAction} disabled={pending || !valid.length}
            onClick={() => setSelected(selected.size === valid.length ? new Set() : new Set(valid.map(row => row.line)))}>
            {selected.size > 0 && selected.size === valid.length ? "Limpar seleção" : "Selecionar todas as diferenças"}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[33rem] text-left text-sm">
            <thead className="bg-sky-100 text-sky-950"><tr>
              <th scope="col" className="p-2">Selecionar</th><th scope="col" className="p-2">Produto</th>
              <th scope="col" className="p-2">Saldo físico</th><th scope="col" className="p-2">Na planilha</th><th scope="col" className="p-2">Situação</th>
            </tr></thead>
            <tbody>{rows.slice((page - 1) * perPage, page * perPage).map(row => <tr className="border-b border-line" key={row.line}>
              <td className="p-2"><input type="checkbox" aria-label={"Selecionar linha " + row.line} checked={selected.has(row.line)}
                disabled={pending || !canApply(row)} onChange={({ target }) => setSelected(before => {
                  const next = new Set(before);
                  if (target.checked) next.add(row.line); else next.delete(row.line);
                  return next;
                })} /></td>
              <th scope="row" className="p-2 font-medium">{row.item?.name || row.label || "Linha " + row.line}
                {row.item && <span className="block text-xs text-stone-600">{row.item.code}</span>}</th>
              <td className="p-2 tabular-nums">{row.item?.expected ?? "—"}</td>
              <td className="p-2 tabular-nums">{row.quantity ?? "—"}</td>
              <td className="p-2"><AdminBadge tone={row.error ? "rose" : canApply(row) ? "amber" : "stone"}>{row.error || (canApply(row) ? "Para confirmar" : "Sem mudança")}</AdminBadge></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button className={adminAction} type="button" aria-label="Página anterior da planilha" disabled={page <= 1}
              onClick={() => setPage(page - 1)}><ChevronLeft className="size-4" aria-hidden /></button>
            <span className="text-sm">Página {page} de {pages}</span>
            <button className={adminAction} type="button" aria-label="Próxima página da planilha" disabled={page >= pages}
              onClick={() => setPage(page + 1)}><ChevronRight className="size-4" aria-hidden /></button>
          </div>
          <Button type="button" disabled={pending || !selected.size} onClick={apply}>
            <RotateCcw className="size-4" aria-hidden /> {pending ? "Aguarde…" : "Atualizar saldos selecionados (" + selected.size + ")"}
          </Button>
        </div>
      </>}
    </div>
  </details>;
}
