"use client";
import { useState, useEffect, useLayoutEffect } from "react";
import { Moon, Sun, Monitor } from "lucide-react";

// A host-injected element can cause React to recreate the document on hydration.
export function RestoreTheme() {
  useLayoutEffect(() => {
    try {
      const saved = localStorage.getItem("ula-theme");
      if (saved === "light" || saved === "dark") {
        document.documentElement.dataset.theme = saved;
      }
    } catch {}
  }, []);
  return null;
}

export default function Theme({ compact = false }: { compact?: boolean }) {
  const [mode, set] = useState("system");
  useEffect(() => {
    const sync = () => set(document.documentElement.dataset.theme || "system");
    sync();
    window.addEventListener("ula-theme", sync);
    return () => window.removeEventListener("ula-theme", sync);
  }, []);
  const Icon = mode === "system" ? Monitor : mode === "dark" ? Moon : Sun;
  return (
    <label
      className={compact ? "themePicker" : "themeSetting"}
      title="Colour theme"
    >
      {compact ? <Icon size={20} aria-hidden /> : "Colour theme"}
      <select
        aria-label="Colour theme"
        value={mode}
        onChange={(e) => {
          const next = e.target.value;
          document.documentElement.dataset.theme = next;
          try {
            localStorage.setItem("ula-theme", next);
          } catch {}
          window.dispatchEvent(new Event("ula-theme"));
        }}
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
