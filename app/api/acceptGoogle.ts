import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hash, issueSession } from "./accounts";
import { read, save } from "./store";
const directCookie = "ula-google";
const email = z.string().trim().email().max(254).toLowerCase();
const json = (data: object) =>
  NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
export function setDirect(res: NextResponse, value: string) {
  res.cookies.set(directCookie, value, {
    httpOnly: true,
    secure:
      (!process.env.ULA_ORIGIN?.startsWith("http://localhost") &&
        process.env.NODE_ENV !== "development") ||
      process.env.ULA_ORIGIN?.startsWith("https:"),
    sameSite: "lax",
    maxAge: value ? 600 : 0,
    path: "/api/identity",
  });
  return res;
}
export async function acceptGoogle(
  req: NextRequest,
  info: { email: string; sub: string; name?: string },
  next?: string,
) {
  const key = "account-" + hash(email.parse(info.email)),
    subject = hash(info.sub);
  const record = await read(key);
  const redirect = (path: string) => json({ next: path });
  if (record?.data.profile) {
    if (record.data.identities?.google !== subject)
      return setDirect(
        redirect(
          next
            ? "/login?error=link&returnTo=" + encodeURIComponent(next)
            : "/?identity=link#Account",
        ),
        "",
      );
    return issueSession(
      req,
      key,
      record.data.version,
      setDirect(redirect(next || "/#Trips"), ""),
      Date.now() + 600000,
    );
  }
  // Keep the suggested name only in the short-lived HTTP-only setup cookie.
  // The stored hash binds the entire cookie, including this optional hint.
  const name = z.string().trim().max(80).catch("").parse(info.name);
  const token =
    randomBytes(32).toString("base64url") +
    "~" +
    Buffer.from(name).toString("base64url");
  if (
    !(await save("google-setup-" + hash(token), {
      key,
      subject,
      expires: Date.now() + 600000,
      etag: record?.etag,
    }))
  )
    throw Error();
  return setDirect(
    redirect(
      next
        ? "/login?setup=google&returnTo=" + encodeURIComponent(next)
        : "/?identity=setup#Account",
    ),
    token,
  );
}
