"use client";

import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext, Suspense, useCallback, useContext, useEffect, useRef, useState, type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

const styles = {
  success: { icon: CircleCheck, card: "border-emerald-300 bg-emerald-50 text-emerald-950" },
  warning: { icon: CircleAlert, card: "border-amber-300 bg-amber-50 text-amber-950" },
  error: { icon: CircleAlert, card: "border-rose-300 bg-rose-50 text-rose-950" },
  info: { icon: Info, card: "border-sky-300 bg-sky-50 text-sky-950" },
} as const;

type Tone = keyof typeof styles;
type Entry = { id: number; message: string; tone: Tone };

const Notifications = createContext<(message: string, tone: Tone) => void>(() => undefined);

function ToastItem({ entry, dismiss }: { entry: Entry; dismiss: (id: number) => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const { id, message, tone } = entry;
  const { icon: Icon, card } = styles[tone];

  useEffect(() => {
    if (hovered || focused) return;
    const timeout = window.setTimeout(() => dismiss(id), tone === "error" || tone === "warning" ? 9000 : 5500);
    return () => window.clearTimeout(timeout);
  }, [dismiss, focused, hovered, id, tone]);

  return <div className={cn("pointer-events-auto grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 rounded-xl border py-2 pr-2 pl-3 shadow-lg", card)}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
    <Icon className="mt-1.5 size-5 shrink-0" aria-hidden />
    <p role={tone === "error" || tone === "warning" ? "alert" : "status"} aria-atomic="true" className="py-1.5 text-sm leading-5 font-semibold [overflow-wrap:anywhere]">{message}</p>
    <button type="button" aria-label="Fechar aviso" className="grid size-8 place-items-center rounded-lg hover:bg-black/10 focus-visible:outline-2 focus-visible:outline-offset-2"
      onClick={() => dismiss(id)}><X className="size-4" aria-hidden /></button>
  </div>;
}

function notificationContainer() {
  const dialogs = document.querySelectorAll<HTMLDialogElement>("dialog:modal");
  return dialogs[dialogs.length - 1] ?? document.body;
}

export function AdminNotifications({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const next = useRef(0);
  const region = useRef<HTMLDivElement>(null);
  const notify = useCallback((message: string, tone: Tone) => {
    setContainer(notificationContainer());
    const entry = { id: ++next.current, message, tone };
    setEntries(current => current.some(shown => shown.message === message && shown.tone === tone)
      ? current : [...current.slice(-3), entry]);
  }, []);
  const dismiss = useCallback((id: number) => setEntries(current => current.filter(entry => entry.id !== id)), []);
  const newest = entries.at(-1)?.id;

  useEffect(() => {
    if (newest === undefined) return;
    // Only descendants of an open modal can receive pointer and keyboard input.
    const observer = new MutationObserver(() => setContainer(notificationContainer()));
    observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ["open"] });
    return () => observer.disconnect();
  }, [newest]);

  useEffect(() => {
    const layer = region.current;
    if (!layer?.isConnected || typeof layer.showPopover !== "function") return;
    if (layer.matches(":popover-open")) layer.hidePopover();
    if (newest !== undefined) layer.showPopover();
  }, [container, newest]);

  return <Notifications.Provider value={notify}>
    {children}
    {container && createPortal(<div ref={region} popover="manual" data-admin-toasts aria-label="Notificações"
      className="pointer-events-none fixed inset-auto top-3 right-3 left-3 z-[100] m-0 max-h-[calc(100dvh-1.5rem)] overflow-y-auto border-0 bg-transparent p-0 text-inherit sm:left-auto sm:w-96 print:hidden">
      <div className="grid gap-2 px-1 pb-2">{entries.map(entry => <ToastItem key={entry.id} entry={entry} dismiss={dismiss} />)}</div>
    </div>, container)}
  </Notifications.Provider>;
}

export function useAdminNotification() {
  return useContext(Notifications);
}

export function Notification({ message, tone = "info", trigger }: {
  message: string | null | undefined; tone?: Tone; trigger?: object | string | number;
}) {
  const notify = useAdminNotification();
  useEffect(() => {
    if (message) notify(message, tone);
  }, [message, notify, tone, trigger]);
  return null;
}

function QueryToast({ saved }: { saved?: boolean }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const notify = useAdminNotification();

  useEffect(() => {
    const error = search.get("erro");
    const googleError = search.get("google_error");
    const connected = search.get("google_connected") === "1";
    const denied = search.get("denied") === "1";
    const complete = saved && search.get("saved") === "1";
    if (!error && !googleError && !connected && !denied && !complete) return;

    if (error) notify(error.slice(0, 500), "warning");
    if (googleError) notify("Não foi possível conectar ao Google. " + googleError.slice(0, 400), "error");
    if (connected) notify("Perfil Google conectado com sucesso.", "success");
    if (denied) notify("Seu perfil não tem acesso a esta área.", "warning");
    if (complete) notify("Alterações salvas com sucesso.", "success");

    const url = new URL(window.location.href);
    if (url.pathname !== pathname || url.searchParams.toString() !== search.toString()) return;
    for (const flag of ["erro", "google_error", "google_connected", "denied", "saved"]) {
      url.searchParams.delete(flag);
    }
    window.history.replaceState(null, "", url);
  }, [notify, pathname, saved, search]);

  return null;
}

export function Toast({ saved }: { saved?: boolean }) {
  return <Suspense fallback={null}><QueryToast saved={saved} /></Suspense>;
}
