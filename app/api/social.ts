import { read, save } from "./store";
export type Activity = {
  kind: "story" | "reply" | "interest" | "question";
  thread: string;
  time: number;
  by: string;
};
export type Community = import("../community/covers").TravellerProfile & {
  hosted?: { id: string; kind: "public" | "open"; shared: number }[];
  following: string[];
  blocked: string[];
  inbox: Activity[];
  seen: number;
};
export function socialKey(uid: string) {
  return "community-" + uid;
}
export function initial(): Community {
  return { following: [], blocked: [], inbox: [], seen: 0 };
}
export async function social(uid: string): Promise<Community> {
  return (await read(socialKey(uid)))?.data ?? initial();
}
export async function notify(uid: string, activity: Activity) {
  if (!uid || uid === activity.by) return;
  for (let i = 0; i < 3; i++) {
    const key = socialKey(uid);
    const record = await read(key);
    const current: Community = record?.data ?? initial();
    if (current.blocked.includes(activity.by)) return;
    const inbox = [
      activity,
      ...current.inbox.filter(
        (a) =>
          a.thread !== activity.thread ||
          a.kind !== activity.kind ||
          a.by !== activity.by,
      ),
    ].slice(0, 40);
    if (await save(key, { ...current, inbox }, record?.etag)) return;
  }
  console.warn("Community notification deferred after conflicting updates");
}
export async function eraseCommunity(uid: string) {
  const key = socialKey(uid);
  const record = await read(key);
  return !record || (await save(key, initial(), record.etag));
}
