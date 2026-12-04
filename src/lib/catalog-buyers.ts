
import { z } from "zod";
import { brazilStates, phoneDigits, type Payment } from "@/lib/catalog";

const compact = (value: string) => value.trim().replace(/\s+/g, " ");
const shortText = (maximum: number) => z.string().max(maximum).transform(compact).pipe(z.string().min(1));
const optionalText = (maximum: number) => z.string().max(maximum).transform(compact);
const addressSchema = z.object({
  city: shortText(60), state: z.enum(brazilStates), district: shortText(60),
  street: shortText(90), number: shortText(15), complement: optionalText(70),
  cep: z.string().regex(/^(?:\d{5}-\d{3})?$/),
});

export function cnpjCharacters(value: string) {
  return value.toUpperCase().replace(/[.\-/\s]/g, "");
}

export function formatCnpj(value: string) {
  const cnpj = cnpjCharacters(value).replace(/[^A-Z0-9]/g, "").slice(0, 14);
  return [cnpj.slice(0, 2), cnpj.slice(2, 5), cnpj.slice(5, 8)].filter(Boolean).join(".")
    + (cnpj.length > 8 ? "/" + cnpj.slice(8, 12) : "")
    + (cnpj.length > 12 ? "-" + cnpj.slice(12) : "");
}

export function isValidCnpj(value: string) {
  const cnpj = cnpjCharacters(value);
  if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
  const digit = (base: string) => {
    const sum = [...base].reverse().reduce((total, char, index) =>
      total + (char.charCodeAt(0) - 48) * (2 + index % 8), 0);
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  const base = cnpj.slice(0, 12);
  const first = digit(base);
  return cnpj.endsWith(String(first) + digit(base + first));
}

export const companySchema = z.object({
  cnpj: z.string().max(32).refine(isValidCnpj, "Informe um CNPJ válido.").transform(cnpjCharacters),
  name: shortText(150),
  delivery: z.enum(["WHATSAPP", "EMAIL"]),
  email: z.union([z.literal(""), z.email().max(254)]).nullable(),
}).superRefine((value, ctx) => {
  if (value.delivery === "EMAIL" && !value.email) {
    ctx.addIssue({ code: "custom", path: ["email"], message: "Informe o e-mail para receber a nota." });
  }
}).transform(value => ({ ...value, email: value.delivery === "EMAIL" ? value.email : null }));

export const buyerSchema = z.object({
  name: shortText(80),
  phone: z.string().max(25).transform(phoneDigits).pipe(z.string().regex(/^[1-9]\d{9,10}$/, "Informe o telefone com DDD.")),
  address: addressSchema.nullable(),
  company: companySchema.nullable(),
  remember: z.boolean(),
});

export type Buyer = z.output<typeof buyerSchema>;
export type Company = z.output<typeof companySchema>;
export type PreviousOrder = {
  buyer: Omit<Buyer, "remember">;
  payment: Payment | null;
  installments: number | null;
  code: string;
};

export const repeatDetailsSchema = buyerSchema.omit({ remember: true });

export function buyerAddressText(address: Buyer["address"]) {
  if (!address) return undefined;
  return [address.street + ", " + address.number, address.complement, address.district, address.city + "/" + address.state,
    address.cep ? "CEP " + address.cep : ""].filter(Boolean).join(" — ");
}

export function companyMessage(company: Company) {
  return [
    "*Compra em nome de empresa*",
    "Razão social " + company.name,
    "CNPJ " + formatCnpj(company.cnpj),
    "Nota fiscal em nome da empresa · " + (company.delivery === "EMAIL" ? "Enviar para " + company.email : "Enviar pelo WhatsApp"),
  ].join("\n");
}
