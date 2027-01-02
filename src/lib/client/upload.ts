// Preserve original data URLs for offline previews and retries.
// An outbox read clones the patch. Its operation ID stays stable across retries.
const completed = new Map<string, { ref: string; time: number }>();
type Transfer = {
  signal: AbortSignal;
  report: (finished: number, total: number) => void;
};
export async function stagePhotos(data: any, transfer?: Transfer) {
  if (!Array.isArray(data.patch?.photos)) return data;
  const photos = [...data.patch.photos];
  const positions = photos.flatMap((p, index) =>
    p.src.startsWith("data:image/jpeg;base64,") ? [index] : [],
  );
  if (!positions.length) return data;
  let cursor = 0,
    finished = 0,
    failed = false;

  async function stage(p: { id: string; src: string }) {
    const key = JSON.stringify([data.owner, data.id, data.op, p.id]);
    const cached = data.op && completed.get(key);
    if (cached && Date.now() - cached.time < 86400000) return cached.ref;
    const response = await fetch("/api", {
      method: "POST",
      signal: transfer?.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "stagePhoto",
        data: { id: data.id, owner: data.owner, photo: p.id, src: p.src },
      }),
    });
    if (response.status >= 500)
      throw new TypeError("Photo upload interrupted. Retry sync.");
    const body = await response.json();
    if (!response.ok) throw Error(body.message);
    if (data.op) {
      if (completed.size >= 256)
        completed.delete(completed.keys().next().value!);
      completed.set(key, { ref: body.src, time: Date.now() });
    }
    return body.src;
  }
  async function worker() {
    while (!failed && cursor < positions.length) {
      transfer?.signal.throwIfAborted();
      const i = positions[cursor++];
      try {
        const src = await stage(photos[i]);
        photos[i] = { ...photos[i], src };
        transfer?.report(++finished, positions.length);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }
  transfer?.report(0, positions.length);
  // Finish in-flight writes before retry, preserving successes in the resume cache.
  const results = await Promise.allSettled([worker(), worker()]);
  transfer?.signal.throwIfAborted();
  for (const result of results)
    if (result.status === "rejected") throw result.reason;
  return { ...data, patch: { ...data.patch, photos } };
}
