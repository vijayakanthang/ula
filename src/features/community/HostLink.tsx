"use client";
import { useEffect, useState } from "react";
type Host = { own?: boolean; handle?: string; canShare?: boolean };
export default function HostLink({
  slug,
  kind,
}: {
  slug: string;
  kind: "open" | "public";
}) {
  const url = "/api/community?" + new URLSearchParams({ id: slug, kind });
  const [host, set] = useState<Host>();
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    set(undefined);
    fetch(url, { signal: c.signal })
      .then(async (r) => {
        if (r.ok) {
          const info = await r.json();
          if (!c.signal.aborted) set(info);
        }
      })
      .catch(() => {});
    return () => c.abort();
  }, [url]);
  async function change() {
    if (
      !host?.handle &&
      !confirm(
        "Link your public traveller profile to this trip? Anyone can see the connection, including your followers.",
      )
    )
      return;
    lock(true);
    warn("");
    try {
      const r = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: host?.handle ? "unfeature" : "feature",
          id: slug,
          kind,
        }),
      });
      if (!r.ok) throw Error((await r.json()).message);
      const next = await fetch(url);
      if (!next.ok) throw Error("Refresh to see your changes.");
      set(await next.json());
    } catch (e) {
      warn(e instanceof Error ? e.message : "Try again.");
    } finally {
      lock(false);
    }
  }
  if (!host?.handle && !host?.own) return null;
  return (
    <section aria-label="Trip host">
      {host.handle && (
        <a href={"/u/" + host.handle}>Hosted by @{host.handle}</a>
      )}{" "}
      {host.own &&
        (host.canShare ? (
          <button disabled={busy} onClick={change}>
            {host.handle
              ? "Remove from my profile"
              : "Feature on my public profile"}
          </button>
        ) : (
          <a href="/community">Create a public host profile</a>
        ))}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
