import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const field = "w-full min-w-0 rounded-lg border border-brand-dark/15 bg-white px-3 text-sm text-brand-dark focus:border-brand-dark/60 focus:outline-none focus:ring-2 focus:ring-brand/60";

type BaseProps = {
  label: string;
  name: string;
  defaultValue?: string | number | null;
  placeholder?: string;
  help?: string;
  required?: boolean;
  className?: string;
};

export function FormInput({
  label,
  name,
  defaultValue,
  placeholder,
  help,
  required,
  className,
  type = "text",
  list,
  maxLength,
  ...constraints
}: BaseProps & Pick<InputHTMLAttributes<HTMLInputElement>, "type" | "list" | "maxLength" | "minLength" | "inputMode" | "min" | "max" | "step">) {
  return (
    <label className={cn("grid min-w-0 content-start gap-2 self-start", className)}>
      <span className="text-sm font-semibold text-brand-dark">{label}</span>
      <input
        name={name}
        type={type}
        list={list}
        maxLength={maxLength}
        {...constraints}
        defaultValue={defaultValue ?? ""}
        placeholder={placeholder}
        required={required}
        className={cn(field, "h-11 placeholder:text-stone-500")}
      />
      {help ? <span className="text-xs leading-5 text-stone-600">{help}</span> : null}
    </label>
  );
}

export function FormTextarea({
  label,
  name,
  defaultValue,
  placeholder,
  help,
  required,
  className,
  rows = 5,
}: BaseProps & { rows?: number }) {
  return (
    <label className={cn("grid min-w-0 content-start gap-2 self-start", className)}>
      <span className="text-sm font-semibold text-brand-dark">{label}</span>
      <textarea
        name={name}
        defaultValue={defaultValue ?? ""}
        placeholder={placeholder}
        required={required}
        rows={rows}
        className={cn(field, "py-3 leading-6 placeholder:text-stone-500")}
      />
      {help ? <span className="text-xs leading-5 text-stone-600">{help}</span> : null}
    </label>
  );
}

export function FormCheckbox({
  label,
  name,
  defaultChecked,
  help,
}: {
  label: string;
  name: string;
  defaultChecked?: boolean;
  help?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-white px-3 py-3 hover:border-brand-dark/25 has-checked:border-brand/70 has-checked:bg-brand/10">
      <input
        name={name}
        type="checkbox"
        defaultChecked={defaultChecked}
        className="mt-0.5 size-4 shrink-0 accent-brand-dark"
      />
      <span>
        <span className="block text-sm font-semibold text-brand-dark">{label}</span>
        {help ? <span className="text-xs leading-5 text-stone-600">{help}</span> : null}
      </span>
    </label>
  );
}

export function FormFile({
  label,
  name,
  help,
  accept = "image/*",
  multiple,
  className,
}: {
  label: string;
  name: string;
  help?: string;
  accept?: string;
  multiple?: boolean;
  className?: string;
}) {
  return (
    <label className={cn("grid min-w-0 content-start gap-2 self-start", className)}>
      <span className="text-sm font-semibold text-brand-dark">{label}</span>
      <input
        name={name}
        type="file"
        accept={accept}
        multiple={multiple}
        className={cn(field, "h-11 py-0 pr-2 pl-0 file:mr-3 file:h-full file:border-0 file:bg-brand/20 file:px-3 file:text-sm file:font-semibold file:text-brand-dark")}
      />
      {help ? <span className="text-xs leading-5 text-stone-600">{help}</span> : null}
    </label>
  );
}

export function FormSelect({
  label,
  name,
  defaultValue,
  help,
  required,
  className,
  options,
}: BaseProps & { options: Array<{ label: string; value: string }> }) {
  return (
    <label className={cn("grid min-w-0 content-start gap-2 self-start", className)}>
      <span className="text-sm font-semibold text-brand-dark">{label}</span>
      <select
        name={name}
        defaultValue={defaultValue ?? ""}
        required={required}
        className={cn(field, "h-11")}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {help ? <span className="text-xs leading-5 text-stone-600">{help}</span> : null}
    </label>
  );
}
