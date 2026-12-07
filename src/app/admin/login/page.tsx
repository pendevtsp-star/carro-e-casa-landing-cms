import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AdminAuthCard } from "@/components/admin/auth-card";
import { LoginForm } from "@/components/admin/login-form";
import { getActiveAdminUser } from "@/lib/admin-auth";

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

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ destino?: string }> }) {
  const destination = (await searchParams).destino === "balcao";
  if (await getActiveAdminUser()) {
    redirect(destination ? "/admin/abrir-balcao" : "/admin");
  }

  return (
    <AdminAuthCard title="Painel Carro & Casa" description="Acesso administrativo">
      <LoginForm counter={destination} />
      <Link href="/admin/redefinir-senha" className="mt-4 inline-block text-sm font-semibold underline underline-offset-4">
        Esqueci minha senha
      </Link>
    </AdminAuthCard>
  );
}
