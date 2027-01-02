import { mediaMode } from "./privateMedia";
import sharp from "sharp";
import { variant, saveVariant } from "./store";
import { createHash } from "node:crypto";
import { z } from "zod";
import { check } from "@/lib/domain/access";
import type { Trip } from "@/lib/domain/model";
import { discard, keys, read, save } from "./store";

const day = () => Math.floor(Date.now() / 86400000);
const prefix = (trip: Trip) => "media-" + trip.id + "-";
const jpeg = "data:image/jpeg;base64,";

export async function stage(
  trip: Trip,
  owner: string,
  id: unknown,
  src: unknown,
) {
  const photo = z
    .string()
    .regex(/^[\w-]{1,80}$/)
    .parse(id);
  const image = z.string().max(4000000).startsWith(jpeg).parse(src);
  const payload = image.slice(jpeg.length);
  const bytes = Buffer.from(payload, "base64");
  check(
    bytes.length >= 4 &&
      bytes.readUInt16BE() === 0xffd8 &&
      bytes.readUInt16BE(bytes.length - 2) === 0xffd9 &&
      bytes.toString("base64") === payload,
  );
  const digest = createHash("sha256")
    .update(JSON.stringify([owner, trip.revision, photo, image]))
    .digest("hex");
  const key = prefix(trip) + day() + "-" + digest;
  // Same user, photo and contents can safely repeat an interrupted write.
  const imageSource = sharp(bytes, { limitInputPixels: 16000000 }).rotate();
  const meta = await imageSource.metadata();
  check(meta.format === "jpeg");
  // Make interrupted object uploads discoverable by sweep(). This marker
  // cannot be attached until all three derivatives have been stored.
  if (mediaMode() !== "legacy") await save(key, { pending: true });
  for (const [size, width] of [
    ["thumb", 320],
    ["card", 800],
    ["full", 1600],
  ] as const) {
    const output = await imageSource
      .clone()
      .resize(width, width, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: size === "full" ? 85 : 76, mozjpeg: true })
      .toBuffer();
    await saveVariant(key, size, output);
  }
  const record = { owner, revision: trip.revision, photo, binary: true };
  const existing = mediaMode() !== "legacy" ? await read(key) : null;
  if (
    !(await save(
      key,
      record,
      existing?.data.pending ? existing.etag : undefined,
    ))
  ) {
    const committed = (await read(key))?.data;
    check(
      committed?.owner === owner &&
        committed.photo === photo &&
        committed.revision === trip.revision,
    );
  }
  return key;
}

export async function photoBytes(src: string, size?: string | null) {
  if (!src.startsWith(jpeg)) {
    const data = await variant(
      src,
      size === "thumb" || size === "card" ? size : "full",
    );
    if (data) return new Uint8Array(data);
  }
  const encoded = src.startsWith(jpeg)
    ? src.slice(jpeg.length)
    : (await read(src))?.data.payload;
  return encoded ? new Uint8Array(Buffer.from(encoded, "base64")) : null;
}

export async function attachPhotos(before: Trip, next: Trip, owner: string) {
  for (const p of next.photos) {
    if (before.photos.some((old) => old.id === p.id)) continue;
    if (p.src.startsWith(jpeg)) {
      p.src = await stage(next, owner, p.id, p.src);
      continue;
    }
    check(
      p.src.startsWith(prefix(next)) &&
        Number(p.src.split("-").at(-2)) >= day() - 1,
    );
    const object = (await read(p.src))?.data;
    check(
      object?.owner === owner &&
        object.photo === p.id &&
        object.revision === before.revision,
    );
  }
}

// Only sweep old objects after reading current references. New edits cannot
// attach these keys after the two-day staging window.
export async function sweep(trip: Trip) {
  const cutoff = day() - 2;
  const candidates = (await keys(prefix(trip))).filter(
    (key) => Number(key.split("-").at(-2)) < cutoff,
  );
  if (!candidates.length) return;
  const current: Trip | undefined = (await read("trip-" + trip.id))?.data.trip;
  const kept = new Set(current?.photos.map((p) => p.src));
  for (const key of candidates) if (!kept.has(key)) await discard(key);
}

export async function removePhotos(before: Trip, next?: Trip) {
  const kept = new Set(next?.photos.map((p) => p.src));
  const objects = next
    ? before.photos.map((p) => p.src)
    : await keys(prefix(before));
  for (const key of objects)
    if (key.startsWith(prefix(before)) && !kept.has(key)) await discard(key);
}
