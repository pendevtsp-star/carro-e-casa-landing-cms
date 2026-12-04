import type { Metadata } from "next";
import { AdminAuthCard } from "@/components/admin/auth-card";
import { PasswordResetForm } from "@/components/admin/password-reset-form";

export const metadata: Metadata = {
  title: "Redefinir senha | Carro & Casa",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function ResetPasswordPage() {
  return (
    <AdminAuthCard title="Redefinir senha" description="Painel Carro & Casa">
      <PasswordResetForm />
    </AdminAuthCard>
  );
}
