import { getActiveAdminUser } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";
import { findCounterProducts } from "@/lib/store-operations";

export async function GET(request: Request) {
  const user = await getActiveAdminUser();
  if (!user) return new Response(null, { status: 401 });
  if (!can(user, "operateCounter")) return new Response(null, { status: 403 });
  const term = new URL(request.url).searchParams.get("busca")?.trim().slice(0, 120);
  const result = term ? await findCounterProducts(term) : { exact: false, products: [] };
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
