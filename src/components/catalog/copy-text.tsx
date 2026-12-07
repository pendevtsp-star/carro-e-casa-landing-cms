
"use client";

import { useState } from "react";
import { useAdminNotification } from "@/components/admin/toast";

export function CopyText({ value, label, notification = false }: { value: string; label: string; notification?: boolean }) {
  const [status, setStatus] = useState("");
  const notify = useAdminNotification();
  return (
    <div className="grid gap-2">
      <button type="button" className="w-fit rounded-md border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-brand-dark"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setStatus("Copiado.");
            if (notification) notify("Copiado.", "success");
          } catch {
            setStatus("Selecione o texto para copiar.");
            if (notification) notify("Selecione o texto para copiar.", "warning");
          }
        }}>{label}</button>
      {!notification && <span role="status" className={status ? "text-sm text-neutral-700" : "sr-only"}>{status}</span>}
      {status.startsWith("Selecione") && <textarea aria-label="Texto para copiar" value={value} readOnly rows={6}
        className="w-full rounded-md border border-neutral-300 bg-white p-3 text-sm" onFocus={event => event.currentTarget.select()} />}
    </div>
  );
}
