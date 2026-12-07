import { AdminNotifications } from "@/components/admin/toast";

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <AdminNotifications>{children}</AdminNotifications>;
}
