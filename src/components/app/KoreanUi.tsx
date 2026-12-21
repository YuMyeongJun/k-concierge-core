"use client";

import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import koKR from "@astryxdesign/core/locales/ko-KR.generated.js";
import type { ReactNode } from "react";

/** Puts the component library's own text (date picker, "Optional", placeholders) in Korean. */
export function KoreanUi({ children }: { children: ReactNode }) {
  return (
    <InternationalizationProvider locale="ko-KR" messages={{ "ko-KR": koKR }}>
      {children}
    </InternationalizationProvider>
  );
}
