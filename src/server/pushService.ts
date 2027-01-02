import { sendNotification } from "web-push";
import { z } from "zod";
import { read, save } from "./store";

// Never send server requests to arbitrary subscriber-provided URLs.
export const pushSubscription = z.object({
  endpoint: z
    .string()
    .max(2048)
    .regex(
      /^https:\/\/(?:fcm\.googleapis\.com\/(?:fcm\/send|wp\/v[\d]+)|updates\.push\.services\.mozilla\.com\/wpush\/v[12]|web\.push\.apple\.com)\/[A-Za-z0-9_:=-]+$/,
    ),
  keys: z.object({
    auth: z.string().regex(/^[\w-]{22}$/),
    p256dh: z.string().regex(/^[\w-]{87}$/),
  }),
});
type Device = { sid: string; subscription: z.infer<typeof pushSubscription> };
export function vapid() {
  const {
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_SUBJECT: subject,
  } = process.env;
  if (
    !publicKey ||
    !privateKey ||
    !subject ||
    !/^[\w-]{87}$/.test(publicKey) ||
    !/^[\w-]{43}$/.test(privateKey) ||
    !/^mailto:[^\s@]+@[^\s@]+$/.test(subject)
  )
    return;
  return { publicKey, privateKey, subject };
}
export async function devices(uid: string) {
  const record = await read("push-" + uid);
  return { etag: record?.etag, list: (record?.data ?? []) as Device[] };
}
export async function clearPush(uid: string, sid?: string) {
  const { list, etag } = await devices(uid);
  if (list.length)
    await save(
      "push-" + uid,
      sid ? list.filter((d) => d.sid !== sid) : [],
      etag,
    );
}
async function deliver(
  uid: string,
  send: typeof sendNotification,
  config: NonNullable<ReturnType<typeof vapid>>,
) {
  const { list, etag } = await devices(uid);
  const keep = await Promise.all(
    list.map(async ({ sid, subscription }) => {
      const session = (await read("session-" + sid))?.data;
      if (!session?.key || !(session.expiry > Date.now())) return false;
      const account = (await read(session.key))?.data;
      if (account?.profile?.id !== uid || account.version !== session.version)
        return false;
      try {
        await send(subscription, "chat", {
          vapidDetails: config,
          TTL: 60,
          timeout: 4000,
          topic: "ula-chat",
        });
        return true;
      } catch (e) {
        // Transient failures must not erase consent or fail a committed message.
        return ![404, 410].includes(
          (e as { statusCode?: number }).statusCode ?? 0,
        );
      }
    }),
  );
  if (keep.includes(false))
    await save(
      "push-" + uid,
      list.filter((_, i) => keep[i]),
      etag,
    );
}
export async function notifyChat(
  tripId: string,
  sender: string,
  send = sendNotification,
) {
  const config = vapid();
  if (!config) return;
  const record = (await read("trip-" + tripId))?.data;
  if (!record?.trip || !record.users[sender]) return;
  const recipients = Object.keys(record.users).filter((id) => id !== sender);
  for (let i = 0; i < recipients.length; i += 8) {
    await Promise.allSettled(
      recipients.slice(i, i + 8).map((uid) => deliver(uid, send, config)),
    );
  }
}
