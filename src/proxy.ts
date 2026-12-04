import { NextResponse, type NextRequest } from "next/server";
import { catalogDeviceCookie, catalogDeviceCookieOptions, catalogDeviceSeconds } from "@/lib/catalog-device-cookie";

const legacyCatalogPath = "/catalogo";

function redirectLegacyCatalog(request: NextRequest) {
  const destination = request.nextUrl.clone();
  destination.pathname = "/loja" + destination.pathname.slice(legacyCatalogPath.length);
  const response = NextResponse.redirect(destination, 308);
  const device = request.cookies.get(catalogDeviceCookie)?.value;
  if (device && /^[\w-]{43}$/.test(device)) {
    response.cookies.set(catalogDeviceCookie, device, { ...catalogDeviceCookieOptions, maxAge: catalogDeviceSeconds });
    response.headers.append("Set-Cookie", catalogDeviceCookie + "=; Max-Age=0; Path=/catalogo; HttpOnly; SameSite=Lax"
      + (catalogDeviceCookieOptions.secure ? "; Secure" : ""));
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const pathname = request.nextUrl.pathname;
  const isLegacyCatalog = pathname === legacyCatalogPath || pathname.startsWith(legacyCatalogPath + "/");
  const response = isLegacyCatalog ? redirectLegacyCatalog(request)
    : host.startsWith("empresas.") && pathname === "/"
      ? NextResponse.rewrite(new URL("/empresas", request.url))
      : NextResponse.next();

  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (pathname === "/admin/redefinir-senha") {
    response.headers.set("Referrer-Policy", "no-referrer");
  }
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  );
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/auth")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|apple-icon.png|icon.png|robots.txt|sitemap.xml).*)",
  ],
};
