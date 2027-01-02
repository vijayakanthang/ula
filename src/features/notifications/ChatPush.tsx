"use client";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import s from "@/styles/modules/notifications.module.css";

export default function ChatPush({ user }: { user: string }) {
  const [key, setKey] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    let active = true;
    async function load() {
      const response = await fetch("/api/push", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      if (!data.publicKey) return;
      const reg = await navigator.serviceWorker.ready;
      const current = await reg.pushManager.getSubscription();
      if (active) {
        setEnabled(
          data.enabled && !!current && Notification.permission === "granted",
        );
        setKey(data.publicKey);
      }
    }
    load().catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  if (!key) return null;
  async function toggle() {
    setWorking(true);
    setNotice("");
    try {
      if (!enabled && (await Notification.requestPermission()) !== "granted") {
        setNotice("Allow notifications in your device settings first.");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const current = await reg.pushManager.getSubscription();
      const subscription = enabled
        ? null
        : (current ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: key,
          })));
      const response = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user, subscription }),
      });
      if (!response.ok) throw Error();
      if (enabled) await current?.unsubscribe().catch(() => {});
      setEnabled(!enabled);
    } catch {
      setNotice(
        "Could not change chat alerts. Check your connection and try again.",
      );
    } finally {
      setWorking(false);
    }
  }
  return (
    <div className={s.bar}>
      <small>
        Get new chat alerts on this device even when Ula is closed. Signing out
        stops them.
      </small>
      <button aria-pressed={enabled} disabled={working} onClick={toggle}>
        <Bell size={16} />
        Chat push {enabled ? "on" : "off"}
      </button>
      {notice && <small role="status">{notice}</small>}
    </div>
  );
}
