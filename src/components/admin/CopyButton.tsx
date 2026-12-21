"use client";

import { Button } from "@astryxdesign/core/Button";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** Copies text to the clipboard and confirms it in place. */
export function CopyButton({ text, label, primary = false }: { text: string; label: string; primary?: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 2000);
  }

  return (
    <Button
      label={state === "copied" ? "복사됨" : state === "failed" ? "복사 실패, 미리보기에서 복사하세요" : label}
      size="sm"
      variant={primary ? "primary" : "secondary"}
      icon={state === "copied" ? <Check size={16} /> : <Copy size={16} />}
      onClick={copy}
    />
  );
}
