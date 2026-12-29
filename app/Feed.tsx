"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import type { Session } from "./contracts";
import Discovery from "./Discovery";
import PublicShell from "./PublicShell";
export default function Feed({ directory = false, enabled = true }) {
  const [session, setSession] = useState<Session>({ listings: [], trips: [] });
  const [status, setStatus] = useState("loading");
  const [cursor, setCursor] = useState<string | null>(null);
  const [more, setMore] = useState<"idle" | "loading" | "error">("idle");
  const pending = useRef<AbortController | null>(null);
  const loadMore = useCallback(async () => {
    if (!cursor || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setMore("loading");
    try {
      const response = await fetch(
        "/api/discovery?cursor=" + encodeURIComponent(cursor),
        { cache: "no-store", signal: controller.signal },
      );
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!Array.isArray(data.listings) || data.nextCursor === cursor)
        throw Error();
      if (data.user?.id !== session.user?.id) {
        location.reload();
        return;
      }
      setSession((prev) => ({
        ...prev,
        listings: [...prev.listings, ...data.listings],
      }));
      setCursor(data.nextCursor ?? null);
      setMore("idle");
    } catch {
      if (!controller.signal.aborted) setMore("error");
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [cursor, session.user?.id]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetch("/api/discovery", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!Array.isArray(data.listings)) throw Error();
        setSession(data);
        setCursor(data.nextCursor ?? null);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => {
      controller.abort();
      pending.current?.abort();
    };
  }, [enabled]);
  return (
    <PublicShell directory={directory} user={session.user}>
      <Discovery
        session={session}
        loadMore={cursor ? loadMore : undefined}
        more={more}
        loading={status === "loading"}
        directory={directory}
        error={status === "error"}
      />
    </PublicShell>
  );
}
