"use client";

import { AppShell } from "@astryxdesign/core/AppShell";
import { IconButton } from "@astryxdesign/core/IconButton";
import { HStack } from "@astryxdesign/core/Stack";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useColorMode } from "@/components/Providers";

const QUERY = "(prefers-color-scheme: dark)";
const subscribe = (notify: () => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

export function ModeIconButton() {
  const { mode, toggle } = useColorMode();
  const osDark = useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
  const isDark = mode === "dark" || (mode === "system" && osDark);
  return (
    <IconButton
      label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      tooltip={isDark ? "Light mode" : "Dark mode"}
      variant="ghost"
      icon={isDark ? <Sun size={18} /> : <Moon size={18} />}
      onClick={toggle}
    />
  );
}

function Mark() {
  return (
    <span className="inline-grid size-7 place-items-center rounded-md bg-inverted text-sm font-extrabold text-(--color-background-body)" aria-hidden="true">
      K
    </span>
  );
}

/** The frame every app screen sits in: a top bar with the product name and the screen's own controls. */
export function AppFrame({
  children,
  homeHref = "/",
  subheading,
  nav,
  end,
  padding = 4,
}: {
  children: React.ReactNode;
  homeHref?: string;
  subheading?: string;
  nav?: React.ReactNode;
  end?: React.ReactNode;
  padding?: 0 | 4 | 6;
}) {
  return (
    <AppShell
      height="auto"
      variant="surface"
      contentPadding={padding}
      topNav={
        <TopNav
          heading={<TopNavHeading logo={<Mark />} heading="K-Concierge" headingHref={homeHref} subheading={subheading} />}
          startContent={nav}
          endContent={
            <HStack gap={1} vAlign="center">
              {end}
              <ModeIconButton />
            </HStack>
          }
        />
      }
    >
      {children}
    </AppShell>
  );
}
