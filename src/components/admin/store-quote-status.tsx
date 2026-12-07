import { CircleCheck, CircleX, Clock3, FileText, PackageCheck } from "lucide-react";
import { AdminBadge } from "@/components/admin/admin-visual";
import type { quoteStatus } from "@/lib/store-quotes";

const states = {
  "Em aberto": { tone: "amber", icon: FileText },
  Convertido: { tone: "emerald", icon: CircleCheck },
  "Concluído": { tone: "emerald", icon: CircleCheck },
  Reservado: { tone: "sky", icon: PackageCheck },
  Cancelado: { tone: "rose", icon: CircleX },
  Vencido: { tone: "stone", icon: Clock3 },
} as const;

export function StoreQuoteStatus({ status }: { status: ReturnType<typeof quoteStatus> }) {
  return <AdminBadge {...states[status]}>{status}</AdminBadge>;
}
