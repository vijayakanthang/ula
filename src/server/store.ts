import { mediaMode, getMedia, putMedia, deleteMedia } from "./privateMedia";
import { getStore } from "@netlify/blobs";
import {
  mkdirSync,
  rmSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync,
} from "node:fs";
const hosted =
  process.env.NETLIFY === "true" || process.env.ULA_STORE === "netlify";
// Next can clone fetch streams. Cancelling one branch of a cloned 404
// can wait indefinitely for its sibling. Drain misses before the Blobs SDK
// calls cancel(), preserving the status and conditional-write headers.
export const blobFetch: typeof fetch = async (url, init) => {
  const response = await fetch(url, { ...init, cache: "no-store" });
  if (response.body && !response.ok) {
    await response.arrayBuffer();
    return new Response(null, {
      status: response.status,
      headers: response.headers,
    });
  }
  return response;
};
const bucket = () =>
  getStore({ name: "ula-v1", consistency: "strong", fetch: blobFetch });
function folder() {
  mkdirSync(".data", { recursive: true });
  return ".data/";
}
export async function keys(prefix: string) {
  if (hosted) return (await bucket().list({ prefix })).blobs.map((b) => b.key);
  return readdirSync(folder()).filter(
    (k) => k.startsWith(prefix) && !k.includes("."),
  );
}
function local(key: string) {
  try {
    return JSON.parse(readFileSync(folder() + key, "utf8"));
  } catch (e: any) {
    if (e.code !== "ENOENT") throw e;
    return null;
  }
}
export async function read(key: string) {
  if (!/^[a-z0-9_-]+$/i.test(key)) throw Error();
  if (hosted) return bucket().getWithMetadata(key, { type: "json" });
  return local(key);
}
export async function save(key: string, data: unknown, etag?: string) {
  if (!/^[a-z0-9_-]+$/i.test(key)) throw Error();
  if (hosted)
    return (
      await bucket().setJSON(
        key,
        data,
        etag ? { onlyIfMatch: etag } : { onlyIfNew: true },
      )
    ).modified;
  if (local(key)?.etag !== etag) return false;
  const temp = folder() + key + "." + crypto.randomUUID();
  writeFileSync(temp, JSON.stringify({ data, etag: crypto.randomUUID() }));
  renameSync(temp, folder() + key);
  return true;
}

export async function discard(key: string) {
  if (!/^media-[a-z0-9-]+$/i.test(key)) throw Error();
  const ids = sizes.map((size) => variantKey(key, size));
  // Keep metadata available to the sweeper until both stores have been cleared.
  if (mediaMode() !== "legacy") await deleteMedia(ids);
  for (const id of [...ids, key]) {
    if (hosted) await bucket().delete(id);
    else rmSync(folder() + id, { force: true });
  }
}

// Check for a change without repeatedly downloading large trip records.
export async function currentEtag(key: string): Promise<string | undefined> {
  if (!/^trip-[a-f0-9-]+$/i.test(key)) throw Error();
  if (hosted) return (await bucket().getMetadata(key))?.etag;
  return local(key)?.etag;
}

// Binary derivatives use a separate prefix so they never enter the trip or
// staged-photo listing. Only the authorized photo endpoint reads them.
export const sizes = ["full", "card", "thumb"] as const;
type Size = (typeof sizes)[number];
function variantKey(key: string, size: Size) {
  if (!/^media-[a-f0-9-]+$/.test(key) || !sizes.includes(size))
    throw Error("Invalid variant");
  return "variant-" + key + "-" + size;
}
export async function saveVariant(key: string, size: Size, bytes: Buffer) {
  const id = variantKey(key, size);
  if (mediaMode() !== "legacy") await putMedia(id, bytes);
  if (hosted)
    await bucket().set(id, new Uint8Array(bytes).buffer, { onlyIfNew: true });
  else writeFileSync(folder() + id, bytes);
}
export async function variant(key: string, size: Size) {
  const id = variantKey(key, size);
  if (mediaMode() === "supabase") {
    const bytes = await getMedia(id);
    if (bytes) return bytes;
  }
  if (hosted) return bucket().get(id, { type: "arrayBuffer" });
  try {
    return new Uint8Array(readFileSync(folder() + id)).buffer;
  } catch (e: any) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
}

// Remember only versions known to contain no public listings. A changed
// ETag always forces a fresh read and we never cache personalized results.
const unpublished = new Map<string, string>();
export function notePrivate(key: string, etag?: string) {
  if (!hosted || !etag) return;
  if (unpublished.size >= 10000)
    unpublished.delete(unpublished.keys().next().value!);
  unpublished.set(key, etag);
}
export async function discoveryKeys(versions?: Map<string, string>) {
  if (!hosted) return keys("trip-");
  const { blobs } = await bucket().list({ prefix: "trip-" });
  return blobs
    .filter(({ key, etag }) => !etag || unpublished.get(key) !== etag)
    .map(({ key, etag }) => {
      if (etag) versions?.set(key, etag);
      return key;
    });
}
