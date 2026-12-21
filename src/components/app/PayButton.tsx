"use client";

import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { VStack } from "@astryxdesign/core/Stack";
import { useState } from "react";

/** Starts checkout for a request and sends the customer to the payment page. */
export function PayButton({ token, label }: { token: string; label: string }) {
  const [error, setError] = useState<string | null>(null);

  async function pay() {
    setError(null);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (response.ok && data?.url) {
        window.location.assign(data.url);
        // Keep the button busy until the browser leaves the page.
        await new Promise((resolve) => window.setTimeout(resolve, 4000));
        return;
      }
      setError(data?.error ?? "Could not start checkout. Please try again.");
    } catch {
      setError("Could not start checkout. Check your connection and try again.");
    }
  }

  return (
    <VStack gap={2}>
      <Button label={label} variant="primary" size="lg" width="100%" clickAction={pay} />
      {error && <Banner status="error" title={error} />}
    </VStack>
  );
}
