import { NextRequest } from "next/server";
import { identify } from "../accounts";
import { read, save } from "../store";
import { social } from "../social";
import { z } from "zod";

const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const handle = z.string().regex(/^[a-z][a-z0-9_]{2,23}$/);
const send = z.object({
  handle,
  text: z.string().trim().min(1).max(1000),
  id: z.string().uuid(),
});
type Sent = { to: string; text: string; time: number; id: string };
async function contact(
  uid: string,
  name: string,
  mine: Awaited<ReturnType<typeof social>>,
) {
  if (!mine.handle || !mine.following.includes(name)) return;
  const peer = (await read("traveller-" + name))?.data.uid;
  if (!peer || peer === uid || mine.blocked.includes(peer)) return;
  const other = await social(peer);
  if (
    other.handle !== name ||
    other.blocked.includes(uid) ||
    !other.following.includes(mine.handle)
  )
    return;
  return { peer, name: other.name, handle: name };
}
export async function GET(req: NextRequest) {
  const { user } = await identify(req);
  if (!user) return reply({}, 401);
  const mine = await social(user.id);
  const q = req.nextUrl.searchParams;
  if (!q.has("handle")) {
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(250)
      .safeParse(q.get("offset") ?? 0);
    if (!offset.success) return reply({}, 400);
    const slice = mine.following.slice(offset.data, offset.data + 12);
    const contacts = await Promise.all(
      slice.map(async (h) => {
        const c = await contact(user.id, h, mine);
        return c ? { name: c.name, handle: c.handle } : null;
      }),
    );
    const next = offset.data + slice.length;
    return reply({
      contacts: contacts.filter(Boolean),
      next: next < mine.following.length ? next : null,
    });
  }
  const name = handle.safeParse(q.get("handle"));
  const c = name.success && (await contact(user.id, name.data, mine));
  if (!c) return reply({}, 404);
  async function messages(from: string, to: string) {
    const sent: Sent[] = (await read("direct-" + from))?.data ?? [];
    return sent
      .filter((m) => m.to === to)
      .map(({ time, text, id }) => ({
        time,
        text,
        id,
        mine: from === user!.id,
      }));
  }
  const history = await Promise.all([
    messages(user.id, c.peer),
    messages(c.peer, user.id),
  ]);
  return reply({
    messages: history
      .flat()
      .sort((a, b) => a.time - b.time || a.id.localeCompare(b.id)),
  });
}
export async function POST(req: NextRequest) {
  const ct = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (ct !== "application/json" || req.headers.get("sec-fetch-site") === "cross-site")
    return reply({}, 403);
  const { user } = await identify(req);
  if (!user) return reply({}, 401);
  const parsed = send.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({}, 400);
  const { id, text, handle } = parsed.data;
  const c = await contact(user.id, handle, await social(user.id));
  if (!c) return reply({}, 404);
  const key = "direct-" + user.id;
  const record = await read(key);
  const sent: Sent[] = record?.data ?? [];
  const existing = sent.find((m) => m.id === id);
  if (existing) return existing.to === c.peer ? reply({ id }) : reply({}, 409);
  const time = Date.now();
  if (sent.filter((m) => time - m.time < 60000).length >= 30)
    return reply({}, 429);
  // A bounded sent history keeps deletion and storage under the sender's control.
  if (
    !(await save(
      key,
      [...sent.slice(-499), { id, text, time, to: c.peer }],
      record?.etag,
    ))
  )
    return reply({}, 409);
  return reply({ id });
}
