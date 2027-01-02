import { NextRequest, NextResponse } from "next/server";
import { hash, identify } from "@/server/accounts";
import { devices, pushSubscription, vapid } from "@/server/pushService";
import { save } from "@/server/store";

export async function GET(req: NextRequest) {
  const { user, sid } = await identify(req);
  if (!user || !sid) return new Response(null, { status: 401 });
  const publicKey = vapid()?.publicKey;
  const current =
    publicKey && (await devices(user.id)).list.find((d) => d.sid === hash(sid));
  return NextResponse.json(
    { publicKey, enabled: !!current },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(req: NextRequest) {
  if (
    req.headers.get("content-type") !== "application/json" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 403 });
  const { user, sid } = await identify(req);
  if (!user || !sid) return new Response(null, { status: 401 });
  const body = await req.json().catch(() => null);
  if (body?.user !== user.id) return new Response(null, { status: 409 });
  const parsed = pushSubscription.nullable().safeParse(body.subscription);
  if (!parsed.success) return new Response(null, { status: 400 });
  const subscription = parsed.data;
  if (subscription && !vapid()) return new Response(null, { status: 503 });
  const { list, etag } = await devices(user.id);
  const token = hash(sid);
  const next = list.filter(
    (d) =>
      d.sid !== token && d.subscription.endpoint !== subscription?.endpoint,
  );
  if (subscription) next.unshift({ sid: token, subscription });
  const ok = await save("push-" + user.id, next.slice(0, 5), etag);
  return new Response(null, { status: ok ? 204 : 409 });
}
