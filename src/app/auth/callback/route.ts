import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { acceptGoogle } from "@/server/acceptGoogle";
import { identify } from "@/server/accounts";
import { safeReturnTo } from "@/lib/shared/returnTo";
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams,
    next = safeReturnTo(params.get("next"));
  const origin = process.env.ULA_ORIGIN
    ? new URL(process.env.ULA_ORIGIN).origin
    : req.nextUrl.origin;
  const redirect = (path: string) =>
    NextResponse.redirect(new URL(safeReturnTo(path), origin), {
      status: 303,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  const error = () =>
    NextResponse.redirect(
      new URL(
        "/login?error=google&returnTo=" + encodeURIComponent(next),
        origin,
      ),
      { status: 303, headers: { "Cache-Control": "no-store" } },
    );
  try {
    const code = params.get("code");
    if (!code) return error();
    if ((await identify(req)).user) return redirect(next);
    const response = NextResponse.next();
    // Exchange PKCE once. Only the Ula session persists after the exchange.
    const client = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => req.cookies.getAll(),
          setAll: (rows) =>
            rows.forEach((c) => {
              if (c.options.maxAge === 0)
                response.cookies.set(c.name, c.value, c.options);
            }),
        },
      },
    );
    const result = await client.auth.exchangeCodeForSession(code);
    if (result.error || !result.data.session) return error();
    const {
      data: { user },
    } = await client.auth.getUser(result.data.session.access_token);
    const info = user?.identities?.find(
      (row) => row.provider === "google",
    )?.identity_data;
    if (
      user?.app_metadata.provider !== "google" ||
      !info?.sub ||
      !info.email ||
      info.email_verified !== true ||
      !user.email_confirmed_at
    )
      return error();
    const session = await acceptGoogle(
      req,
      { email: info.email, sub: info.sub, name: info.name },
      next,
    );
    if (!session.ok) return error();
    const { next: path } = await session.json();
    const dest = path.startsWith("/login?")
      ? NextResponse.redirect(new URL(path, origin), {
          status: 303,
          headers: {
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
          },
        })
      : redirect(path);
    for (const c of [...response.cookies.getAll(), ...session.cookies.getAll()])
      dest.cookies.set(c);
    return dest;
  } catch {
    return error();
  }
}
