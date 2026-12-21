"use client";

import { LinkProvider } from "@astryxdesign/core/Link";
import { Theme } from "@astryxdesign/core/theme";
import NextLink from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { defaultThemeSlug, themes } from "@/astryx-themes";

type Mode = "light" | "dark" | "system";
const STORAGE_KEY = "kc-mode";

const ModeContext = createContext<{ mode: Mode; toggle: () => void }>({ mode: "system", toggle: () => {} });

export function useColorMode() {
  return useContext(ModeContext);
}

/** Renders its children in the dark palette whatever the page mode is. Used for the site's black panels. */
export function DarkTheme({ children }: { children: React.ReactNode }) {
  return (
    <Theme theme={themes[defaultThemeSlug]} mode="dark">
      {children}
    </Theme>
  );
}

/** App-wide theme, colour mode and client-side link component. */
export function Providers({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<Mode>("system");

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    // Reading a browser-only preference after hydration; there is no server value to derive it from.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === "light" || saved === "dark") setMode(saved);
  }, []);

  const toggle = useCallback(() => {
    setMode((current) => {
      const isDark = current === "dark" || (current === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      const next = isDark ? "light" : "dark";
      window.localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.dataset.theme = next;
      return next;
    });
  }, []);

  const value = useMemo(() => ({ mode, toggle }), [mode, toggle]);

  return (
    <ModeContext.Provider value={value}>
      <LinkProvider component={NextLink}>
        <Theme theme={themes[defaultThemeSlug]} mode={mode}>
          {children}
        </Theme>
      </LinkProvider>
    </ModeContext.Provider>
  );
}
