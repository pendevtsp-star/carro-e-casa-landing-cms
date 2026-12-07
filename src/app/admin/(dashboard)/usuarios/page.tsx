import { ShieldCheck, UserPlus, Users } from "lucide-react";
import { deleteAdminUser, saveAdminUser } from "@/app/admin/actions";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { adminDangerAction, adminPanel } from "@/components/admin/admin-controls";
import { AdminSectionTitle, adminTones, type AdminTone } from "@/components/admin/admin-visual";
import { cn } from "@/lib/utils";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { PasswordResetLink } from "@/components/admin/password-reset-link";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { additionalAdminRoles, adminRoles, normalizeAdminRole, operationalRoles, roleDescriptions, roleLabels } from "@/lib/admin-permissions";
import { prisma } from "@/lib/prisma";
import { teamPath } from "@/lib/store-team";

const roleTone = {
  owner: "amber", admin: "amber", seller: "indigo", cashier: "emerald", stock: "sky", editor: "violet", media: "stone", catalog: "sky",
} as const satisfies Record<(typeof adminRoles)[number], AdminTone>;

type PageProps = {
  searchParams: Promise<{ saved?: string; erro?: string; equipe?: string }>;
};

async function getUsers() {
  return prisma.adminUser.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, institutionalEmail: true, role: true, extraRoles: true, isActive: true },
  });
}

type User = Awaited<ReturnType<typeof getUsers>>[number];

function UserForm({ user, isOwner, suggested }: {
  user?: User; isOwner: boolean; suggested?: { id: string; name: string; email: string | null } | null;
}) {
  const roleOptions = adminRoles.filter(role => isOwner || role !== "owner").map((role) => ({
    value: role,
    label: roleLabels[role],
  }));

  return (
    <form action={saveAdminUser} className="grid gap-4">
      {user ? <input type="hidden" name="id" value={user.id} /> : null}
      {!user && suggested && <>
        <input type="hidden" name="teamMemberId" value={suggested.id} />
        <p className="text-sm font-semibold text-indigo-950">Este acesso será vinculado à ficha de {suggested.name}.</p>
      </>}
      <div className="grid gap-4 md:grid-cols-2">
        <FormInput label="Nome" name="name" defaultValue={user?.name ?? suggested?.name} required />
        <FormInput label="E-mail" name="email" type="email" defaultValue={user?.email ?? suggested?.email} required />
        <FormInput
          label="E-mail institucional"
          name="institutionalEmail"
          type="email"
          defaultValue={user?.institutionalEmail}
          help="Opcional. Aparece no card Meu e-mail institucional do usuário."
        />
        <FormSelect
          label="Perfil principal"
          name="role"
          defaultValue={user?.role ?? "seller"}
          options={roleOptions}
          required
        />
        <FormInput label={user ? "Nova senha" : "Senha"} name="password" type="password" minLength={12} maxLength={72} required={!user} help={user ? "Preencha apenas para trocar." : "Use 12 caracteres ou mais."} />
      </div>
      <fieldset className="grid gap-2 rounded-xl border border-indigo-200 bg-indigo-50/65 p-3">
        <legend className="px-1 text-sm font-bold text-indigo-950">Acessos adicionais</legend>
        <p className="text-sm text-stone-700">Marque as outras funções que a pessoa pode exercer com o mesmo login.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {operationalRoles.map(role => <label key={role} className="flex min-h-10 items-center gap-2 rounded-lg border border-indigo-100 bg-white px-3 text-sm font-medium">
            <input type="checkbox" name="extraRoles" value={role} defaultChecked={user?.extraRoles.includes(role)} />
            {roleLabels[role]}
          </label>)}
        </div>
      </fieldset>
      <FormCheckbox label="Usuário ativo" name="isActive" defaultChecked={user?.isActive ?? true} />
      <Button type="submit" className="w-fit">{user ? "Salvar usuário" : "Criar usuário"}</Button>
    </form>
  );
}

export default async function UsuariosPage({ searchParams }: PageProps) {
  const actor = await requireCapability("manageUsers");
  const isOwner = actor.role === "owner";
  const [params, users] = await Promise.all([searchParams, getUsers()]);
  const suggested = typeof params.equipe === "string" && /^[a-z0-9]{1,64}$/i.test(params.equipe)
    ? await prisma.storeTeamMember.findFirst({ where: { id: params.equipe, userId: null }, select: { id: true, name: true, email: true } }) : null;

  return (
    <AdminPage
      title="Usuários"
      appearance={{ tone: "indigo", icon: Users }}
      description="Gerencie contas, permissões e links de redefinição de senha."
      saved={params.saved === "1"}
      actions={<Button href={teamPath} variant="secondary">Ver equipe</Button>}
    >
      <AdminRecord title="Perfis disponíveis">
        <div className="grid gap-3 md:grid-cols-2">
          {adminRoles.map((role) => (
            <div key={role} className={cn("rounded-xl border p-4", adminTones[roleTone[role]].surface)}>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-dark"><ShieldCheck className="size-4 shrink-0" aria-hidden />{roleLabels[role]}</p>
              <p className="mt-1 text-xs leading-5 text-stone-700">{roleDescriptions[role]}</p>
            </div>
          ))}
        </div>
      </AdminRecord>
      <section id="novo-usuario" className={adminPanel + " scroll-mt-24"}>
        <AdminSectionTitle icon={UserPlus} tone="indigo">Novo acesso</AdminSectionTitle>
        <UserForm key={suggested?.id} isOwner={isOwner} suggested={suggested} />
      </section>
      <div className="grid gap-4">
        {users.map((user) => (
          <AdminRecord key={user.id} title={user.name} tone={user.isActive ? roleTone[normalizeAdminRole(user.role)] : "stone"} meta={[normalizeAdminRole(user.role), ...additionalAdminRoles(user.role, user.extraRoles)].map(role => roleLabels[role]).join(" · ") + (user.isActive ? " · Ativo" : " · Inativo")}>
            {user.role === "owner" && !isOwner ? <p className="text-sm text-stone-600">Conta gerenciada pelos sócios.</p> : <>
            <UserForm user={user} isOwner={isOwner} />
            {user.isActive && <PasswordResetLink userId={user.id} />}
            {user.id !== actor.id && <form action={deleteAdminUser}>
              <input type="hidden" name="id" value={user.id} />
              <button type="submit" className={adminDangerAction}>
                Excluir usuário
              </button>
            </form>}
            </>}
          </AdminRecord>
        ))}
      </div>
    </AdminPage>
  );
}
