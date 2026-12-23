// Preserve original data URLs for offline previews and retries.
// An outbox read clones the patch. Its operation ID stays stable across retries.
const completed = new Map<string, { ref: string; time: number }>();
export async function stagePhotos(data: any) {
  if (!Array.isArray(data.patch?.photos)) return data;
  const photos = [];
  for (const p of data.patch.photos) {
    if (!p.src.startsWith("data:image/jpeg;base64,")) {
      photos.push(p);
      continue;
    }
    const key = JSON.stringify([data.owner, data.id, data.op, p.id]);
    const cached = data.op && completed.get(key);
    if (cached && Date.now() - cached.time < 86400000) {
      photos.push({ ...p, src: cached.ref });
      continue;
    }
    const response = await fetch("/api", {
      method: "POST",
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
    photos.push({ ...p, src: body.src });
  }
  return { ...data, patch: { ...data.patch, photos } };
}
