
"use client";

import { ProductPhoto } from "@/components/catalog/product-photo";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, X } from "lucide-react";
import type { Ref } from "react";
import { maxQuantity, money, type CartLine, type Product } from "@/lib/catalog";

export type DrawerProduct = Pick<Product, "id" | "name" | "price" | "promotionPrice" | "stock" | "imageUrl">;

export function CartDrawer({ dialog, items, products, setQuantity }: {
  dialog: Ref<HTMLDialogElement>;
  items: CartLine[];
  products: DrawerProduct[];
  setQuantity: (id: string, quantity: number) => boolean;
}) {
  const byId = new Map(products.map(product => [product.id, product]));
  const subtotal = items.reduce((sum, item) => {
    const product = byId.get(item.id);
    return sum + (product ? (product.promotionPrice ?? product.price) * item.quantity : 0);
  }, 0);
  const control = "inline-grid size-9 place-items-center text-brand-dark hover:bg-neutral-100 disabled:opacity-40";
  return (
    <dialog
      ref={dialog} id="catalog-cart-drawer" aria-labelledby="cart-drawer-title"
      className="fixed inset-0 m-0 ml-auto h-dvh max-h-none w-full max-w-md border-0 bg-white p-0 text-brand-dark shadow-2xl backdrop:bg-brand-dark/55"
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b border-neutral-200 p-5">
          <h2 className="inline-flex items-center gap-2 text-xl font-extrabold" id="cart-drawer-title"><ShoppingBag size={21} aria-hidden /> Seu carrinho</h2>
          <form method="dialog">
            <button aria-label="Fechar carrinho" className="grid size-10 place-items-center rounded-full bg-neutral-100 hover:bg-neutral-200"><X size={20} aria-hidden /></button>
          </form>
        </header>
        <ul className="min-h-0 flex-1 divide-y divide-neutral-200 overflow-y-auto px-5">
          {items.map(item => {
            const product = byId.get(item.id);
            const name = product?.name ?? "Produto indisponível";
            const price = product ? product.promotionPrice ?? product.price : 0;
            return (
              <li key={item.id} className="flex gap-3 py-4">
                {product && <ProductPhoto imageUrl={product.imageUrl} alt="" showDefaultCover width={64} height={64} className="size-16 shrink-0 rounded-lg object-cover" />}
                <div className="grid min-w-0 flex-1 gap-2">
                  <div className="flex flex-wrap justify-between gap-x-3">
                    <p className="text-sm font-bold">{name}</p>
                    {product && <strong className="text-sm">{money(price * item.quantity)}</strong>}
                  </div>
                  {product && <p className="text-xs text-neutral-600">{money(price)} por unidade</p>}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center overflow-hidden rounded-md border border-neutral-300">
                      <button type="button" className={control} disabled={item.quantity <= 1} aria-label={"Diminuir quantidade de " + name} onClick={() => setQuantity(item.id, item.quantity - 1)}><Minus size={15} aria-hidden /></button>
                      <output className="min-w-8 px-1 text-center text-sm font-bold" aria-label={"Quantidade de " + name}>{item.quantity}</output>
                      <button type="button" className={control} disabled={!product || item.quantity >= Math.min(product.stock, maxQuantity)} aria-label={"Aumentar quantidade de " + name} onClick={() => setQuantity(item.id, item.quantity + 1)}><Plus size={15} aria-hidden /></button>
                    </span>
                    <button type="button" onClick={() => setQuantity(item.id, 0)} aria-label={"Remover " + name} className="p-1 text-xs font-semibold text-neutral-700 underline">Remover</button>
                  </div>
                  {(!product || item.quantity > product.stock) && <p className="text-xs text-red-800">Quantidade indisponível.</p>}
                </div>
              </li>
            );
          })}
          {!items.length && <li className="py-6 text-sm text-neutral-700">Seu carrinho está vazio.</li>}
        </ul>
        {items.length > 0 && (
          <div className="grid gap-3 border-t border-neutral-200 p-5">
            <div className="flex justify-between gap-3 text-sm font-bold"><span>Subtotal dos produtos</span><span>{money(subtotal)}</span></div>
            <p className="text-xs text-neutral-700">Frete e descontos por pagamento são calculados na finalização.</p>
            <Link href="/loja/carrinho" onClick={event => event.currentTarget.closest("dialog")?.close()} className="rounded-lg bg-brand p-3 text-center text-sm font-extrabold">Ir para finalização</Link>
          </div>
        )}
      </div>
    </dialog>
  );
}
