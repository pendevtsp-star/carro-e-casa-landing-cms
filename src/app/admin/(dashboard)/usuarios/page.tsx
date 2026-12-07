import { deleteAdminUser, saveAdminUser } from "@/app/admin/actions";
import { AdminPage, AdminRecord } from "@/components/admin/admin-page";
import { Alert } from "@/components/admin/alert";
import { adminDangerAction, adminPanel } from "@/components/admin/admin-controls";
import { FormCheckbox, FormInput, FormSelect } from "@/components/admin/form-input";
import { PasswordResetLink } from "@/components/admin/password-reset-link";
import { Button } from "@/components/ui/button";
import { requireCapability } from "@/lib/admin-auth";
import { adminRoles, normalizeAdminRole, roleDescriptions, roleLabels } from "@/lib/admin-permissions";
import { prisma } from "@/lib/prisma";

type PageProps = {
  searchParams: Promise<{ saved?: string; erro?: string }>;
};

async function getUsers() {
  return prisma.adminUser.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, institutionalEmail: true, role: true, isActive: true },
  });
}

type User = Awaited<ReturnType<typeof getUsers>>[number];

function UserForm({ user, isOwner }: { user?: User; isOwner: boolean }) {
  const roleOptions = adminRoles.filter(role => isOwner || role !== "owner").map((role) => ({
    value: role,
    label: roleLabels[role],
  }));

  return (
    <form action={saveAdminUser} className="grid gap-4">
      {user ? <input type="hidden" name="id" value={user.id} /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <FormInput label="Nome" name="name" defaultValue={user?.name} required />
        <FormInput label="E-mail" name="email" type="email" defaultValue={user?.email} required />
        <FormInput
          label="E-mail institucional"
          name="institutionalEmail"
          type="email"
          defaultValue={user?.institutionalEmail}
          help="Opcional. Aparece no card Meu e-mail institucional do usuário."
        />
        <FormSelect
          label="Perfil de acesso"
          name="role"
          defaultValue={user?.role ?? "seller"}
          options={roleOptions}
          required
        />
        <FormInput label={user ? "Nova senha" : "Senha"} name="password" type="password" minLength={12} maxLength={72} required={!user} help={user ? "Preencha apenas para trocar." : "Use 12 caracteres ou mais."} />
      </div>
      <FormCheckbox label="Usuário ativo" name="isActive" defaultChecked={user?.isActive ?? true} />
      <Button type="submit" className="w-fit">{user ? "Salvar usuário" : "Criar usuário"}</Button>
    </form>
  );
}

export default async function UsuariosPage({ searchParams }: PageProps) {
  const actor = await requireCapability("manageUsers");
  const isOwner = actor.role === "owner";
  const [params, users] = await Promise.all([searchParams, getUsers()]);

  return (
    <AdminPage
      title="Usuários"
      description="Gerencie contas, permissões e links de redefinição de senha."
      saved={params.saved === "1"}
    >
      {params.erro && <Alert tone="warning">{params.erro}</Alert>}
      <AdminRecord title="Perfis disponíveis">
        <div className="grid gap-3 md:grid-cols-2">
          {adminRoles.map((role) => (
            <div key={role} className="rounded-md border border-brand-dark/10 bg-white p-4">
              <p className="text-sm font-semibold text-brand-dark">{roleLabels[role]}</p>
              <p className="mt-1 text-xs leading-5 text-brand-dark/55">{roleDescriptions[role]}</p>
            </div>
          ))}
        </div>
      </AdminRecord>
      <section className={adminPanel}>
        <h2 className="text-lg font-semibold text-brand-dark">Novo funcionário</h2>
        <UserForm isOwner={isOwner} />
      </section>
      <div className="grid gap-4">
        {users.map((user) => (
          <AdminRecord key={user.id} title={user.name} meta={roleLabels[normalizeAdminRole(user.role)] + (user.isActive ? " · Ativo" : " · Inativo")}>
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
