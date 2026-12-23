import type { Trip, Member } from "./model";

export const inviteLifetime = 7 * 86400000;

const transitions: Record<string, string[]> = {
  Planning: ["Active", "Settling", "Completed", "Cancelled"],
  Active: ["Settling", "Completed", "Cancelled"],
  Settling: ["Active", "Completed", "Cancelled"],
  Completed: ["Settling"],
  Cancelled: ["Planning"],
};

export function canTransition(from: string, to: string) {
  return from === to || transitions[from]?.includes(to) === true;
}

export function validInvite(t: Trip, code: string, now = Date.now()) {
  if (!code || ["Completed", "Cancelled"].includes(t.stage)) return false;
  if (t.code === code) return (t.codeExpires ?? 0) > now;
  return t.members.some(
    (m) =>
      m.role === "Guest" &&
      !t.departed?.includes(m.id) &&
      t.claims?.[m.id] === code &&
      (t.claimExpires?.[m.id] ?? 0) > now,
  );
}

function requireChange(condition: unknown): asserts condition {
  if (!condition) throw Error("Invalid change");
}

// Called only on the current revision, with the actor resolved from the session.
// Returning false delegates unrelated actions to the route.
export function membership(
  record: { trip: Trip; users: Record<string, string> },
  actor: Member,
  action: string,
  data: { member?: unknown; guest?: unknown },
  token: () => string,
) {
  const { trip: t, users } = record;
  const leader = actor.role === "Leader";
  const target = t.members.find((m) => m.id === data.member);
  switch (action) {
    case "invite":
    case "revoke": {
      requireChange(leader || actor.role === "Co-leader");
      const create = action === "invite";
      requireChange(!create || !["Completed", "Cancelled"].includes(t.stage));
      const deadline = Date.now() + inviteLifetime;
      if (data.guest !== undefined) {
        const id = data.guest;
        requireChange(
          typeof id === "string" &&
            t.members.some((m) => m.id === id && m.role === "Guest") &&
            !t.departed?.includes(id),
        );
        if (create) {
          t.claims = { ...t.claims, [id]: token() };
          t.claimExpires = { ...t.claimExpires, [id]: deadline };
        } else {
          delete t.claims?.[id];
          delete t.claimExpires?.[id];
        }
      } else if (create) {
        t.code = token();
        t.codeExpires = deadline;
      } else {
        delete t.code;
        delete t.codeExpires;
      }
      break;
    }
    case "guestManager":
      requireChange(
        leader &&
          (data.member === "" ||
            (target && target.role !== "Guest" && target.id !== actor.id)),
      );
      t.guestManager = target?.id;
      break;
    case "transfer":
      requireChange(
        leader &&
          !t.transferTo &&
          target &&
          target.role !== "Guest" &&
          target.id !== actor.id,
      );
      t.transferTo = target.id;
      break;
    case "acceptTransfer": {
      const previous = t.members.find((m) => m.role === "Leader");
      requireChange(
        previous && actor.id === t.transferTo && actor.role !== "Guest",
      );
      previous.role = "Co-leader";
      actor.role = "Leader";
      delete t.transferTo;
      delete t.guestManager;
      break;
    }
    case "cancelTransfer":
      requireChange(t.transferTo && (leader || actor.id === t.transferTo));
      delete t.transferTo;
      break;
    case "remove":
    case "leave": {
      requireChange(action === "leave" || leader);
      const leaving = action === "leave" ? actor : target;
      requireChange(
        leaving &&
          leaving.role !== "Leader" &&
          !t.departed?.includes(leaving.id),
      );
      const id = leaving.id;
      if (
        leaving.role === "Co-leader" ||
        (action === "remove" && leaving.role !== "Guest")
      ) {
        delete t.code;
        delete t.codeExpires;
        delete t.claims;
        delete t.claimExpires;
      }
      delete t.claims?.[id];
      delete t.claimExpires?.[id];
      for (const uid of Object.keys(users))
        if (users[uid] === id) delete users[uid];
      if (t.transferTo === id) delete t.transferTo;
      if (t.guestManager === id) delete t.guestManager;
      if (t.tracker === id) delete t.tracker;
      if (t.personal) t.personal = t.personal.filter((e) => e.by !== id);
      delete t.nameConsent?.[id];
      const withdrawn = new Set<string>();
      for (const photo of t.photos) {
        if (photo.author !== id) continue;
        photo.consent = false;
        withdrawn.add(photo.id);
      }
      if (t.story)
        t.story.photoIds = t.story.photoIds.filter(
          (photoId: string) => !withdrawn.has(photoId),
        );
      // Preserve ledger references and allow settlement through the guest workflow.
      t.departed = [...(t.departed ?? []), id];
      leaving.role = "Guest";
      delete leaving.upi;
      break;
    }
    default:
      return false;
  }
  return true;
}
