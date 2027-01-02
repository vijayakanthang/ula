import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { mailEnabled, requestReset, redeemReset } from "@/server/resetEmail";
export function GET() {
  return NextResponse.json(
    { enabled: mailEnabled() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(req: NextRequest) {
  const fail = (message: string, status = 400) =>
    NextResponse.json({ message }, { status });
  if (
    req.headers.get("content-type") !== "application/json" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("Use the Ula app.", 403);
  if (!mailEnabled()) return fail("Email recovery is unavailable.", 503);
  const email = z.string().trim().email().max(254).toLowerCase();
  const result = z
    .union([
      z.strictObject({ email }),
      z.strictObject({
        email,
        code: z.string().trim().length(24),
        password: z.string().min(10).max(128),
      }),
    ])
    .safeParse(await req.json().catch(() => null));
  if (!result.success)
    return fail("Check the email, code and password length.");
  const input = result.data;
  if ("code" in input) {
    if (!(await redeemReset(input.email, input.code, input.password)))
      return fail("Invalid or expired code. Request a new code.");
  } else {
    // Send asynchronously so the response does not reveal a verified address.
    after(async () => {
      try {
        await requestReset(input.email);
      } catch {
        console.error("Password reset delivery failed");
      }
    });
  }
  return NextResponse.json({ ok: true });
}
