import { redirect } from "next/navigation";
import { cache } from "react";

import { auth } from "@/auth";
import { can, type AdminCapability } from "@/lib/admin-permissions";
import { prisma } from "@/lib/prisma";

export const getActiveAdminUser = cache(async () => {
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return null;

  const user = await prisma.adminUser.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      extraRoles: true,
      institutionalEmail: true,
      isActive: true,
      passwordVersion: true,
    },
  });

  if (!user?.isActive || user.id !== session.user?.id ||
      user.passwordVersion !== (session.user.passwordVersion ?? 0)) return null;

  return user;
});

export async function getCurrentAdminUser() {
  const user = await getActiveAdminUser();
  if (!user) redirect("/admin/login");
  return user;
}

export async function requireCapability(capability: AdminCapability) {
  const user = await getCurrentAdminUser();

  if (!can(user, capability)) {
    redirect("/admin?denied=1");
  }

  return user;
}
