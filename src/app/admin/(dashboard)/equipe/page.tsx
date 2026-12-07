import { Search, UserRoundPlus, Users } from "lucide-react";
import { saveTeamProfileAction } from "@/app/admin/operations-contacts-actions";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { adminPanel } from "@/components/admin/admin-controls";
import { AdminBadge, AdminSectionTitle } from "@/components/admin/admin-visual";
import { FinanceOperationForm, FinanceSubmit } from "@/components/admin/finance-operation-form";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { Button } from "@/components/ui/button";
import type { StoreTeamMember } from "@/generated/prisma/client";
import { requireCapability } from "@/lib/admin-auth";
import { additionalAdminRoles, normalizeAdminRole, roleLabels } from "@/lib/admin-permissions";
import { prisma } from "@/lib/prisma";
import { teamPath } from "@/lib/store-team";

type Member = StoreTeamMember & { user: { id: string; name: string; email: string; role: string; isActive: boolean; extraRoles: string[] } | null };

function MemberForm({ member }: { member?: Member }) {
  const user = member?.user;
  return <FinanceOperationForm action={saveTeamProfileAction}>
    {member && <>
      <input name="id" type="hidden" value={member.id} />
      <input name="version" type="hidden" value={member.updatedAt.toISOString()} />
    </>}
    {user && <p className="text-sm text-stone-700">Acesso vinculado a {user.email}. Nome e permissões são gerenciados em Usuários.</p>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {!user && <FormInput label="Nome" name="name" defaultValue={member?.name} required minLength={2} maxLength={120} />}
      <FormInput label="Função na loja" name="jobTitle" defaultValue={member?.jobTitle} maxLength={100} />
      <FormInput label="Telefone com DDD" name="phone" defaultValue={member?.phone} type="tel" maxLength={30} />
      <FormInput label="E-mail de contato" name="email" defaultValue={member?.email} type="email" maxLength={254} />
    </div>
    {!user && <FormCheckbox label="Pessoa ativa na equipe" name="active" defaultChecked={member?.active ?? true} />}
    <FinanceSubmit>{member ? "Salvar ficha" : "Cadastrar na equipe"}</FinanceSubmit>
  </FinanceOperationForm>;
}

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ busca?: string; acesso?: string }> }) {
  const actor = await requireCapability("manageUsers");
  const query = await searchParams;
  const term = typeof query.busca === "string" ? query.busca.trim().slice(0, 120) : "";
  const access = query.acesso === "com" || query.acesso === "sem" ? query.acesso : "";
  const members = await prisma.storeTeamMember.findMany({
    where: {
      userId: access === "com" ? { not: null } : access === "sem" ? null : undefined,
      ...(term ? { OR: [
        { name: { contains: term, mode: "insensitive" } }, { jobTitle: { contains: term, mode: "insensitive" } },
        { user: { name: { contains: term, mode: "insensitive" } } },
      ] } : {}),
    }, orderBy: [{ name: "asc" }, { id: "asc" }],
    include: { user: { select: { id: true, name: true, email: true, role: true, isActive: true, extraRoles: true } } },
  });
  return <AdminPage title="Equipe" appearance={{ tone: "indigo", icon: Users }}
    description="Mantenha as fichas da equipe e consulte quem já tem acesso ao sistema."
    actions={<Button href="/admin/usuarios" variant="secondary">Gerenciar usuários e permissões</Button>}>
    <section className={adminPanel + " border-indigo-200"}>
      <AdminSectionTitle icon={UserRoundPlus} tone="indigo">Pessoa sem acesso ao sistema</AdminSectionTitle>
      <p className="text-sm text-stone-700">Quem já tem usuário aparece na lista abaixo. Use este cadastro para quem ainda não precisa entrar no painel.</p>
      <MemberForm />
    </section>
    <section className={adminPanel}>
      <AdminSectionTitle icon={Users} tone="indigo">Pessoas da equipe</AdminSectionTitle>
      <form action={teamPath} className="flex flex-wrap items-end gap-2">
        <FormInput label="Nome ou função" name="busca" defaultValue={term} maxLength={120} className="min-w-0 flex-1 basis-44" />
        <FormSelect label="Usuário vinculado" name="acesso" defaultValue={access} options={[
          { value: "", label: "Todos" }, { value: "com", label: "Com usuário" }, { value: "sem", label: "Sem usuário" },
        ]} />
        <Button type="submit" variant="secondary" className="h-11"><Search className="size-4" aria-hidden /> Buscar</Button>
      </form>
      {!members.length && <p className="text-sm text-stone-700">Nenhuma pessoa encontrada.</p>}
      {members.map(member => {
        const user = member.user;
        const status = user ? (user.isActive ? "Acesso ativo" : "Acesso inativo") : member.active ? "Sem acesso" : "Inativo · Sem acesso";
        return <AdminRecord key={member.id} title={user?.name ?? member.name} tone={(user?.isActive ?? member.active) ? "indigo" : "stone"}
          meta={[member.jobTitle, status].filter(Boolean).join(" · ")}>
          {user && <div className="flex flex-wrap gap-1.5">
            {[normalizeAdminRole(user.role), ...additionalAdminRoles(user.role, user.extraRoles)].map(role => <AdminBadge key={role} tone="indigo">{roleLabels[role]}</AdminBadge>)}
          </div>}
          {user?.role === "owner" && actor.role !== "owner"
            ? <p className="text-sm text-stone-700">Ficha gerenciada pelos sócios.</p>
            : <MemberForm member={member} key={member.updatedAt.toISOString()} />}
          {!user && <Button href={"/admin/usuarios?equipe=" + member.id + "#novo-usuario"} variant="secondary" className="w-fit">Criar acesso para esta pessoa</Button>}
        </AdminRecord>;
      })}
    </section>
  </AdminPage>;
}
