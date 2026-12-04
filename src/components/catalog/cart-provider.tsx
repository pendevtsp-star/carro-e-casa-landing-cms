
"use client";

import { ShoppingBag } from "lucide-react";
import { createContext, useContext, useRef, useSyncExternalStore, useState } from "react";
import { CartDrawer, type DrawerProduct } from "@/components/catalog/cart-drawer";
import { maxCartLines, maxQuantity, type CartLine, type Product } from "@/lib/catalog";

const key = "carro-casa-catalog-cart";
const cartEvent = "carro-casa-catalog-cart-change";
const emptyCart = "[]";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(cartEvent, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(cartEvent, callback);
  };
}

function getSnapshot() {
  try { return localStorage.getItem(key) || emptyCart; } catch { return emptyCart; }
}

const CartContext = createContext<{
  items: CartLine[];
  setQuantity: (id: string, quantity: number) => boolean;
  ready: boolean;
  openCart: () => void;
} | null>(null);

function parseCart(raw: string): CartLine[] {
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const items = value.filter(item => item && typeof item.id === "string" && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= maxQuantity);
    return [...new Map(items.map(item => [item.id, { id: item.id, quantity: item.quantity }])).values()].slice(0, maxCartLines);
  } catch { return []; }
}

export function CatalogCartProvider({ children, products }: { children: React.ReactNode; products: DrawerProduct[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const raw = useSyncExternalStore(subscribe, getSnapshot, () => "");
  const items = parseCart(raw);
  function setQuantity(id: string, quantity: number) {
    const current = parseCart(getSnapshot());
    const existing = current.some(item => item.id === id);
    const next = quantity === 0 ? current.filter(item => item.id !== id)
      : existing ? current.map(item => item.id === id ? { id, quantity } : item) : [...current, { id, quantity }];
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > maxQuantity || next.length > maxCartLines) return false;
    try {
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event(cartEvent));
      return true;
    } catch { return false; }
  }
  function openCart() {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }
  return (
    <CartContext.Provider value={{ items, setQuantity, ready: Boolean(raw), openCart }}>
      {children}
      <CartDrawer dialog={dialog} items={items} products={products} setQuantity={setQuantity} />
    </CartContext.Provider>
  );
}

export function useCatalogCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("Carrinho indisponível.");
  return cart;
}

export function CartLink() {
  const { items, openCart } = useCatalogCart();
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <button type="button" data-metric-click="cart" onClick={openCart} aria-haspopup="dialog" aria-controls="catalog-cart-drawer" className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-bold text-brand-dark">
      <ShoppingBag size={17} aria-hidden /> Carrinho <span className="rounded-full bg-brand-dark px-2 py-0.5 text-xs text-white">{count}</span>
    </button>
  );
}

export function AddToCart({ product }: { product: Pick<Product, "id" | "stock" | "name"> }) {
  const { items, setQuantity, openCart } = useCatalogCart();
  const quantity = items.find(item => item.id === product.id)?.quantity ?? 0;
  const [message, setMessage] = useState("");
  return (
    <>
      <button type="button" data-metric-click="add-item" disabled={quantity >= Math.min(product.stock, maxQuantity)}
        aria-label={product.stock === 0 ? product.name + " esgotado" : "Adicionar " + product.name + " ao carrinho"}
        className="w-full rounded-lg bg-brand px-3 py-2.5 text-sm font-bold text-brand-dark hover:brightness-95 disabled:cursor-default disabled:bg-neutral-100 disabled:text-neutral-600"
        onClick={() => {
          if (setQuantity(product.id, quantity + 1)) { setMessage(""); openCart(); }
          else setMessage("Não foi possível adicionar. Confira o limite do carrinho.");
        }}>
        {product.stock === 0 ? "Esgotado" : quantity >= Math.min(product.stock, maxQuantity) ? "Limite no carrinho" : "Adicionar ao carrinho"}
      </button>
      <span className={message ? "text-xs text-red-800" : "sr-only"} role="status">{message}</span>
    </>
  );
}
