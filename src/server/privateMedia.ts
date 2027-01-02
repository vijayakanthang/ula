// Photo GET keeps enforcing current membership and consent. The browser never
// receives a service credential or a direct URL that outlives those checks.
export function mediaMode() {
  const mode = process.env.ULA_MEDIA_STORE || "legacy";
  if (mode !== "legacy" && mode !== "mirror" && mode !== "supabase")
    throw Error("Invalid ULA_MEDIA_STORE");
  return mode;
}

async function request(
  method: "GET" | "POST" | "DELETE",
  id: string,
  body?: BodyInit,
) {
  const origin = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!origin || !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin) || !key)
    throw Error("Private media storage configuration missing");
  const response = await fetch(
    origin +
      "/storage/v1/object/ula-media" +
      (id ? "/" + encodeURIComponent(id) : ""),
    {
      method,
      body,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
      headers: {
        apikey: key,
        ...(key.startsWith("eyJ") ? { Authorization: "Bearer " + key } : {}),
        ...(method === "POST"
          ? { "Content-Type": "image/jpeg", "x-upsert": "true" }
          : {}),
        ...(method === "DELETE" ? { "Content-Type": "application/json" } : {}),
      },
    },
  );
  if (response.ok) return response;
  // Older Storage versions use HTTP 400 for missing objects. Do not turn
  // auth, quota, bucket or network errors into silent legacy reads.
  const error = await response.json().catch(() => null);
  if (
    method === "GET" &&
    [400, 404].includes(response.status) &&
    (error?.code === "NoSuchKey" || error?.message === "Object not found")
  )
    return null;
  throw Error("Private media " + method + " failed (" + response.status + ")");
}

export async function putMedia(id: string, bytes: Buffer) {
  // Immutable, content-derived keys make retries safe.
  const result = await request("POST", id, new Uint8Array(bytes));
  await result?.arrayBuffer();
}
export async function getMedia(id: string) {
  const result = await request("GET", id);
  return result ? result.arrayBuffer() : null;
}
export async function deleteMedia(ids: string[]) {
  const result = await request("DELETE", "", JSON.stringify({ prefixes: ids }));
  await result?.arrayBuffer();
}
