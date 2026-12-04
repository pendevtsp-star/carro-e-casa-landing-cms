import Image from "next/image";

export function AdminAuthCard({ title, description, children }: {
  title: string; description: string; children: React.ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center bg-[#f7f4e8] px-5 py-10">
      <section className="w-full max-w-md rounded-lg border border-brand-dark/10 bg-white p-6 shadow-[0_24px_80px_rgba(5,8,10,0.12)]">
        <div className="mb-8 flex items-center gap-3">
          <span className="relative size-14 shrink-0 overflow-hidden rounded-full bg-brand">
            <Image src="/brand/logo-carro-casa.jpg" alt="" fill sizes="56px" className="object-cover" priority />
          </span>
          <div>
            <h1 className="text-balance text-xl font-semibold text-brand-dark">{title}</h1>
            <p className="text-sm text-brand-dark/65">{description}</p>
          </div>
        </div>
        {children}
      </section>
    </main>
  );
}
