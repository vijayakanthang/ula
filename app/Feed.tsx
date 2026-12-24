"use client";
import { useEffect, useState } from "react";
import type { Session } from "./contracts";
import Discovery from "./Discovery";
import PublicShell from "./PublicShell";
export default function Feed({ directory = false, enabled = true }) {
  const [session, setSession] = useState<Session>({ listings: [], trips: [] });
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetch("/api/discovery", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!Array.isArray(data.listings)) throw Error();
        setSession(data);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [enabled]);
  return (
    <PublicShell directory={directory} user={session.user}>
      <Discovery
        session={session}
        loading={status === "loading"}
        directory={directory}
        error={status === "error"}
      />
    </PublicShell>
  );
}
