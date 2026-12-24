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
  if (hosted) return bucket().delete(key);
  rmSync(folder() + key, { force: true });
}

// Check for a change without repeatedly downloading large trip records.
export async function currentEtag(key: string): Promise<string | undefined> {
  if (!/^trip-[a-f0-9-]+$/i.test(key)) throw Error();
  if (hosted) return (await bucket().getMetadata(key))?.etag;
  return local(key)?.etag;
}
