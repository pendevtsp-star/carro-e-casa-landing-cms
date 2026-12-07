import type { Metadata } from "next";

export const metadata: Metadata = { manifest: "/balcao.webmanifest" };

export default function StoreOperationsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
