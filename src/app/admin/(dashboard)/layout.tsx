import type { Metadata } from "next";

import { getCurrentAdminUser } from "@/lib/admin-auth";
import { AdminLayout } from "@/components/admin/admin-layout";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
      noarchive: true,
    },
  },
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentAdminUser();
  return <AdminLayout access={{ role: user.role, extraRoles: user.extraRoles }} name={user.name}>{children}</AdminLayout>;
}
