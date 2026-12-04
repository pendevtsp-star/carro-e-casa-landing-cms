
import { promotionLabels } from "@/lib/catalog-promotions";

const badgeColors = {
  active: "bg-green-100 text-green-900",
  scheduled: "bg-blue-100 text-blue-900",
  ended: "bg-neutral-100 text-neutral-700",
  none: "text-neutral-600",
};

export function PromotionBadge({ status }: { status: keyof typeof promotionLabels }) {
  return <span className={"inline-block whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold " + badgeColors[status]}>{promotionLabels[status]}</span>;
}
