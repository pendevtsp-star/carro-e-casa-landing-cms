"use client";

import { createContext, useContext, useTransition, type FormEvent, type ReactNode } from "react";
import type { FinanceResult } from "@/app/admin/finance-actions";
import { useAdminNotification } from "@/components/admin/toast";
import { Button } from "@/components/ui/button";

const Pending = createContext(false);

export function FinanceOperationForm({ action, children, className = "grid gap-3" }: {
  action: (state: FinanceResult, form: FormData) => Promise<FinanceResult>;
  children: ReactNode; className?: string;
}) {
  const notify = useAdminNotification();
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    start(async () => {
      const next = await action({}, data);
      if (next.error) notify(next.error, "error");
      if (next.success) notify(next.success, "success");
    });
  }
  return <Pending.Provider value={pending}><form onSubmit={submit} className={className}>{children}</form></Pending.Provider>;
}

export function FinanceSubmit({ children, secondary = false }: { children: ReactNode; secondary?: boolean }) {
  const pending = useContext(Pending);
  return <Button type="submit" variant={secondary ? "secondary" : "primary"} className="w-fit" disabled={pending}>
    {pending ? "Salvando…" : children}
  </Button>;
}
