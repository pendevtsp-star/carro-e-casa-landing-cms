
import { z } from "zod";
import { brazilStates } from "@/lib/catalog";

const result = z.object({
  localidade: z.string().trim().min(1).max(60),
  uf: z.enum(brazilStates),
  bairro: z.string().trim().max(60),
  logradouro: z.string().trim().max(90),
});

export async function GET(_request: Request, { params }: { params: Promise<{ cep: string }> }) {
  const { cep } = await params;
  if (!/^\d{8}$/.test(cep)) return Response.json({ error: "Informe um CEP de oito dígitos." }, { status: 400 });

  try {
    const response = await fetch("https://viacep.com.br/ws/" + cep + "/json/", {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Consulta indisponível");
    const payload: unknown = await response.json();
    if (payload && typeof payload === "object" && "erro" in payload && (payload.erro === true || payload.erro === "true")) {
      return Response.json({ error: "CEP não encontrado. Confira os dígitos ou preencha o endereço." }, { status: 404 });
    }
    const address = result.parse(payload);
    return Response.json({ city: address.localidade, state: address.uf, district: address.bairro, street: address.logradouro });
  } catch {
    return Response.json({ error: "A consulta de CEP está indisponível. Preencha o endereço manualmente." }, { status: 503 });
  }
}
