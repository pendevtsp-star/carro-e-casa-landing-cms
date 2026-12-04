export const catalogDeviceCookie = "carro_casa_cliente";
export const catalogDeviceSeconds = 30 * 24 * 60 * 60;

export const catalogDeviceCookieOptions = {
  path: "/loja",
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") ?? true,
};
