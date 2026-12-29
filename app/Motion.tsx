"use client";
import { useState, useEffect } from "react";
export default function Motion() {
  const [mode, set] = useState("system");
  useEffect(() => set(document.documentElement.dataset.motion || "system"), []);
  return (
    <label>
      Motion on this device
      <select
        value={mode}
        onChange={(e) => {
          const value = e.target.value;
          set(value);
          document.documentElement.dataset.motion = value;
          try {
            localStorage.setItem("ula-motion", value);
          } catch {}
        }}
      >
        <option value="system">Use device setting</option>
        <option value="reduce">Reduced</option>
        <option value="full">Full</option>
      </select>
    </label>
  );
}
