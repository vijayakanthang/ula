import { randomBytes } from "node:crypto";
import { hash, passwordFields } from "./accounts";
import { read, save } from "./store";

export function mailEnabled() {
  return !!(process.env.RESEND_API_KEY && process.env.ULA_EMAIL_FROM);
}
export async function requestReset(email: string) {
  const key = "account-" + hash(email);
  const account = (await read(key))?.data;
  if (!account?.digest || !account.profile?.verified || !account.version)
    return;
  const id = "reset-" + account.profile.id;
  const prior = await read(id);
  const now = Date.now();
  if (prior?.data.sent > now - 60000) return;
  const window =
    prior?.data.until > now ? prior.data : { until: now + 3600000, count: 0 };
  if (window.count >= 5) return;
  const code = randomBytes(18).toString("base64url");
  if (
    !(await save(
      id,
      {
        digest: hash(code),
        version: account.version,
        sent: now,
        until: window.until,
        count: window.count + 1,
      },
      prior?.etag,
    ))
  )
    return;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.ULA_EMAIL_FROM,
      to: [email],
      subject: "Reset your Ula password",
      text:
        "Paste this code into Ula within ten minutes to reset your password:\n\n" +
        code +
        "\n\nNever share this code. If you did not request it, ignore this email.",
    }),
  });
  if (!response.ok) throw Error("Email unavailable");
}
export async function redeemReset(
  email: string,
  code: string,
  password: string,
) {
  const key = "account-" + hash(email);
  const record = await read(key);
  const account = record?.data;
  if (!account?.digest || !account.profile?.verified) return false;
  const id = "reset-" + account.profile.id;
  const row = await read(id);
  if (
    !row?.data.digest ||
    row.data.version !== account.version ||
    row.data.sent <= Date.now() - 600000 ||
    row.data.digest !== hash(code)
  )
    return false;
  const updated = {
    ...account,
    ...(await passwordFields(password)),
    version: crypto.randomUUID(),
  };
  delete updated.recovery;
  delete updated.identities;
  if (!(await save(id, { ...row.data, digest: null }, row.etag))) return false;
  return save(key, updated, record.etag);
}
