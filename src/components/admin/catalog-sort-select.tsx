"use client";

import { FormSelect } from "@/components/admin/form-input";

export function CatalogSortSelect({ value, options }: { value: string; options: Array<{ value: string; label: string }> }) {
  return (
    <div className="max-w-full" onChange={event => {
      if (event.target instanceof HTMLSelectElement) event.target.form?.requestSubmit();
    }}>
      <FormSelect label="Ordenação" name="ordenacao" defaultValue={value} options={options} className="max-w-full" />
    </div>
  );
}
