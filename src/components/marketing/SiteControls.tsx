"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useColorMode } from "@/components/Providers";

const QUERY = "(prefers-color-scheme: dark)";
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

/** Light/dark switch. Shows the mode a press would switch to. */
export function ModeButton({ label }: { label: string }) {
  const { mode, toggle } = useColorMode();
  const osDark = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
  const isDark = mode === "dark" || (mode === "system" && osDark);
  return (
    <button type="button" className="mk-iconbtn" onClick={toggle} aria-label={label} title={label}>
      {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
    </button>
  );
}
