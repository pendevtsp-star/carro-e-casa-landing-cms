import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { getActiveAdminUser } from "@/lib/admin-auth";
import { buildGoogleOAuthUrl } from "@/lib/google-business";

export async function GET() {
  const user = await getActiveAdminUser();
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://lojacarroecasa.com.br";
  if (!user) {
    return NextResponse.redirect(new URL("/admin/login", baseUrl));
  }

  try {
    const state = randomBytes(24).toString("base64url");
    const cookieStore = await cookies();
    cookieStore.set("google_oauth_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 10 * 60,
    });

    return NextResponse.redirect(buildGoogleOAuthUrl(state));
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "google_oauth_not_configured";
    const url = new URL("/admin/avaliacoes", baseUrl);
    url.searchParams.set("google_error", message.slice(0, 120));
    return NextResponse.redirect(url);
  }
}
