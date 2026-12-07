import { FormSelect } from "@/components/admin/form-input";
import type { CarrierOption } from "@/lib/store-carriers";

export function CarrierSelect({ carriers, assigned, className }: {
  carriers: CarrierOption[]; assigned?: CarrierOption | null; className?: string;
}) {
  const options = assigned && !carriers.some(carrier => carrier.id === assigned.id) ? [...carriers, assigned] : carriers;
  return <FormSelect name="carrierId" label="Transportadora" defaultValue={assigned?.id ?? ""} className={className}
    options={[
      { value: "", label: "Sem transportadora vinculada" },
      ...options.map(carrier => ({ value: carrier.id, label: carrier.name + (carrier.active ? "" : " (inativa)") })),
    ]} />;
}
