
"use client";

import { useEffect, useState } from "react";
import { forgetCatalogBuyer, lookupCatalogBuyer } from "@/app/loja/actions";
import { cnpjCharacters, formatCnpj, isValidCnpj, type Company, type PreviousOrder } from "@/lib/catalog-buyers";
import { formatPhone, phoneDigits } from "@/lib/catalog";

export const emptyCompany: Company = { cnpj: "", name: "", delivery: "WHATSAPP", email: "" };

const field = "h-11 w-full rounded-md border border-neutral-300 bg-white px-3 font-normal text-brand-dark";

export function CheckoutBuyer({
  name, setName, phone, setPhone, company, setCompany, remember, setRemember, restore, recoveryUrl, onForget,
}: {
  name: string;
  setName: (value: string) => void;
  phone: string;
  setPhone: (value: string) => void;
  company: Company | null;
  setCompany: (value: Company | null) => void;
  remember: boolean;
  setRemember: (value: boolean) => void;
  restore: (order: PreviousOrder) => void;
  recoveryUrl: string;
  onForget: () => void;
}) {
  const digits = phoneDigits(phone);
  const cnpj = cnpjCharacters(company?.cnpj ?? "");
  const target = isValidCnpj(cnpj) ? "CNPJ:" + cnpj : /^[1-9]\d{9,10}$/.test(digits) ? "PHONE:" + digits : "";
  const [results, setResults] = useState<{ key: string; rows: PreviousOrder[] }>({ key: "", rows: [] });
  const [dismissed, setDismissed] = useState(false);
  const previous = !dismissed && results.key === target ? results.rows : [];
  const [forgetting, setForgetting] = useState(false);
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (!target) return;
    let current = true;
    const timer = setTimeout(() => {
      const [kind, value] = target.split(":");
      void lookupCatalogBuyer({ kind, value }).then(rows => {
        if (current) setResults({ key: target, rows });
      }).catch(() => undefined);
    }, 350);
    return () => { current = false; clearTimeout(timer); };
  }, [target]);

  async function forget() {
    setForgetting(true);
    try {
      await forgetCatalogBuyer();
      setResults({ key: "", rows: [] });
      setRemember(false);
      onForget();
      setFeedback("O acesso aos dados salvos foi removido deste aparelho.");
    } catch {
      setFeedback("Não foi possível remover o acesso. Tente novamente.");
    } finally { setForgetting(false); }
  }

  return (
    <div className="grid gap-3">
      <label className="grid gap-1 text-sm font-semibold">Telefone com DDD
        <input className={field} name="phone" type="tel" autoComplete="tel" required value={phone} placeholder="(82) 99999-9999"
          onChange={event => { setDismissed(false); setPhone(formatPhone(event.currentTarget.value)); }} />
      </label>
      {previous.length > 0 && (
        <section className="grid gap-2 rounded-lg border border-brand/60 bg-brand/10 p-3" aria-label="Dados de compras anteriores">
          <p className="text-sm font-bold">{previous.length === 1 ? "Dados do último pedido encontrado" : "Usar dados de uma compra anterior"}</p>
          {previous.map(order => (
            <button type="button" key={order.code} className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-left text-sm font-semibold"
              onClick={() => { setDismissed(true); restore(order); }}>
              {order.buyer.company ? order.buyer.company.name + " · " + formatCnpj(order.buyer.company.cnpj) : "Pessoa física"}
              <span className="block text-xs font-normal text-neutral-700">Pedido {order.code}</span>
            </button>
          ))}
        </section>
      )}
      {feedback && <p role="status" className="text-sm">{feedback}</p>}
      <label className="grid gap-1 text-sm font-semibold">Nome de quem está fazendo o pedido
        <input className={field} name="name" required maxLength={80} autoComplete="name" value={name} onChange={event => setName(event.currentTarget.value)} />
      </label>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-bold">Em nome de quem é o pedido?</legend>
        <label className="flex gap-2 text-sm"><input type="radio" name="buyerType" checked={!company} onChange={() => { setDismissed(false); setCompany(null); }} /> Pessoa física</label>
        <label className="flex gap-2 text-sm"><input type="radio" name="buyerType" checked={Boolean(company)} onChange={() => { setDismissed(false); setCompany(emptyCompany); }} /> Pessoa jurídica</label>
      </fieldset>
      {company && (
        <fieldset className="grid gap-3 rounded-lg border border-neutral-200 p-3">
          <legend className="px-1 text-sm font-bold">Dados para nota fiscal</legend>
          <label className="grid gap-1 text-sm font-semibold">CNPJ
            <input className={field} name="cnpj" value={formatCnpj(company.cnpj)} required autoComplete="off" spellCheck={false}
              onChange={event => { setDismissed(false); setCompany({ ...company, cnpj: formatCnpj(event.currentTarget.value) }); }} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">Razão social
            <input className={field} name="companyName" value={company.name} maxLength={150} required autoComplete="organization"
              onChange={event => setCompany({ ...company, name: event.currentTarget.value })} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">Como prefere receber a nota?
            <select className={field} value={company.delivery}
              onChange={event => setCompany({ ...company, delivery: event.currentTarget.value === "EMAIL" ? "EMAIL" : "WHATSAPP" })}>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="EMAIL">E-mail</option>
            </select>
          </label>
          {company.delivery === "EMAIL" && <label className="grid gap-1 text-sm font-semibold">E-mail para a nota
            <input className={field} type="email" name="invoiceEmail" value={company.email ?? ""} maxLength={254} required
              onChange={event => setCompany({ ...company, email: event.currentTarget.value })} />
          </label>}
        </fieldset>
      )}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1 accent-brand" checked={remember} onChange={event => setRemember(event.currentTarget.checked)} />
        <span><strong>Lembrar meus dados neste aparelho</strong><span className="block text-xs text-neutral-700">Guarda contato, endereço, empresa e preferência de pagamento para próximas compras.</span></span>
      </label>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        {results.rows.length > 0 && <button type="button" disabled={forgetting} className="w-fit underline" onClick={() => void forget()}>Esquecer neste aparelho</button>}
        <a className="underline" href={recoveryUrl} target="_blank" rel="noopener noreferrer">Recuperar dados em outro aparelho</a>
      </div>
    </div>
  );
}
