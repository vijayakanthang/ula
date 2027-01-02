import { setTimeout as delay } from "node:timers/promises";
import type { NextRequest } from "next/server";
import { z } from "zod";
import type { Trip } from "@/lib/domain/model";
import { identify } from "@/server/accounts";
import { currentEtag, read } from "@/server/store";
import { memberView } from "@/server/view";

const headers = {
  "Cache-Control": "private, no-store, no-transform",
  "Content-Type": "text/event-stream",
  "X-Accel-Buffering": "no",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams;
  const id = z.uuid().safeParse(query.get("trip"));
  const since = z.coerce
    .number()
    .int()
    .nonnegative()
    .safeParse(query.get("since"));
  if (
    !id.success ||
    !since.success ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 400 });
  const key = "trip-" + id.data;

  async function snapshot() {
    const { user } = await identify(req);
    if (!user) return null;
    const row = await read(key);
    const trip: Trip | undefined = row?.data.trip;
    const member = trip?.members.find((m) => m.id === row.data.users[user.id]);
    if (!trip || !member) return null;
    return { trip, member, etag: row.etag };
  }

  // New clients advertise support. Older tabs still expect a filtered snapshot.
  const invalidate =
    process.env.ULA_TRIP_EVENTS === "invalidate" && query.get("events") === "1";
  const initial = await snapshot();
  if (!initial)
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });

  // One update at most per request. A bounded lifetime lets EventSource
  // reconnect between serverless function invocations without losing updates.
  // Deliberate planning edits need fewer storage probes than conversation.
  const interval = query.get("mode") === "workspace" ? 2000 : 1000;
  const until = Date.now() + 7000;
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (value: string) =>
        controller.enqueue(encoder.encode(value + "\n\n"));
      send("retry: 800\n: ready");
      try {
        let row = initial;
        while (!req.signal.aborted) {
          if ((row.trip.revision ?? 0) !== since.data) {
            if (invalidate) send("event: changed\ndata: {}");
            else
              send("data: " + JSON.stringify(memberView(row.trip, row.member)));
            break;
          }
          if (Date.now() + interval > until) break;
          await delay(interval, undefined, { signal: req.signal });
          if (row.etag && (await currentEtag(key)) === row.etag) continue;
          const latest = await snapshot();
          if (!latest || latest.member.id !== initial.member.id) {
            send("event: revoked\ndata: {}");
            break;
          }
          row = latest;
        }
      } finally {
        if (!req.signal.aborted) controller.close();
      }
    },
  });
  return new Response(body, { headers });
}
