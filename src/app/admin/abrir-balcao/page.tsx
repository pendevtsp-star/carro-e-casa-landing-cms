import { redirect } from "next/navigation";
import { getActiveAdminUser } from "@/lib/admin-auth";
import { can } from "@/lib/admin-permissions";

export default async function OpenStoreApp() {
  const user = await getActiveAdminUser();
  if (!user) redirect("/admin/login?destino=balcao");
  redirect(can(user.role, "operateCounter") ? "/admin/operacao/balcao" : "/admin");
}
