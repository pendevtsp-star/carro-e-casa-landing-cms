import { Toast } from "@/components/admin/toast";

export function AdminPage({
  title,
  description,
  saved,
  children,
}: {
  title: string;
  description?: string;
  saved?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-7xl gap-5 sm:gap-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-balance text-2xl font-bold text-brand-dark sm:text-3xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-3xl text-pretty text-sm leading-6 text-stone-700">
              {description}
            </p>
          ) : null}
        </div>
      </div>
      <Toast saved={saved} />
      {children}
    </div>
  );
}
