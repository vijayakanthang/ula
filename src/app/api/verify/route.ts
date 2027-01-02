import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hash, identify } from "@/server/accounts";
import { read, save } from "@/server/store";

function fail(message: string, status = 400) {
  return NextResponse.json({ message }, { status });
}
// This route is available only with a configured sender. The address must
// match the signed-in account, including accounts created before verification.
export async function POST(req: NextRequest) {
  if (
    req.headers.get("content-type") !== "application/json" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("Same-site requests only.", 403);
  const { user, session, account } = await identify(req);
  if (!user) return fail("Sign in again.", 401);
  const apiKey = process.env.RESEND_API_KEY,
    from = process.env.ULA_EMAIL_FROM;
  if (!apiKey || !from) return fail("Email delivery is unavailable.", 503);
  const input = z
    .object({
      email: z.string().trim().email().max(254).toLowerCase(),
      code: z
        .string()
        .regex(/^\d{6}$/)
        .optional(),
    })
    .safeParse(await req.json().catch(() => null));
  if (!input.success)
    return fail("Enter your account email and a six-digit code.");
  const { email, code } = input.data;
  if (session.data.key !== "account-" + hash(email))
    return fail("Use the email address you signed up with.");
  const key = "verification-" + user.id,
    prior = await read(key),
    now = Date.now();
  if (!code) {
    if (prior?.data.sent > now - 60000)
      return fail("Wait a minute before sending another code.", 429);
    const pin = String(randomInt(100000, 1000000));
    if (
      !(await save(
        key,
        { sent: now, tries: 0, digest: hash(user.id + pin) },
        prior?.etag,
      ))
    )
      return fail("Retry later.", 409);
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Verify your Ula email",
        text: "Your Ula code is " + pin + ". It expires in ten minutes.",
      }),
    }).catch(() => null);
    if (!result?.ok) return fail("Delivery failed. Retry in a minute.", 502);
  } else {
    const row = prior?.data;
    if (!row || row.sent < now - 600000 || row.tries >= 5)
      return fail("Request a fresh code.");
    const ok = hash(user.id + code) === row.digest;
    if (
      !(await save(key, { ...row, tries: ok ? 5 : row.tries + 1 }, prior.etag))
    )
      return fail("Try again.", 409);
    if (!ok) return fail("Incorrect verification code.");
    if (
      !(await save(
        session.data.key,
        {
          ...account.data,
          profile: { ...account.data.profile, verified: true },
        },
        account.etag,
      ))
    )
      return fail("Account changed. Send a new code.", 409);
  }
  return NextResponse.json({ ok: true });
}
