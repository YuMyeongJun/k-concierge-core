"use client";

import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Button } from "@astryxdesign/core/Button";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { useActionState, useRef, useState } from "react";
import { runAdminAction, type ActionState } from "@/app/admin/actions";

/**
 * A form bound to the control-tower action. Shows the outcome next to the
 * button that caused it and blocks a second submit while one is in flight.
 * With `confirm`, a dialog asks before anything is sent.
 */
export function OpForm({
  intent,
  hidden = {},
  label,
  variant = "secondary",
  size = "sm",
  confirm,
  children,
}: {
  intent: string;
  hidden?: Record<string, string>;
  label: string;
  variant?: "primary" | "secondary" | "ghost" | "destructive";
  size?: "sm" | "md";
  /** What the dialog says. Used for actions that reach the outside world or cannot be undone. */
  confirm?: { title: string; description: string };
  children?: React.ReactNode;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(runAdminAction, null);
  const [asking, setAsking] = useState(false);
  const confirmed = useRef(false);
  const form = useRef<HTMLFormElement | null>(null);

  return (
    <form
      ref={form}
      action={action}
      onSubmit={(event) => {
        if (confirm && !confirmed.current) {
          event.preventDefault();
          setAsking(true);
        }
        confirmed.current = false;
      }}
    >
      <input type="hidden" name="intent" value={intent} />
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <VStack gap={2}>
        {children}
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Button label={label} type="submit" variant={variant} size={size} isLoading={pending} />
          {state && (
            <Text type="supporting" color={state.ok ? "secondary" : undefined} className={state.ok ? undefined : "text-error"}>
              <span role="status">{state.message}</span>
            </Text>
          )}
        </HStack>
      </VStack>
      {confirm && (
        <AlertDialog
          isOpen={asking}
          onOpenChange={setAsking}
          title={confirm.title}
          description={confirm.description}
          actionLabel={label}
          cancelLabel="닫기"
          actionVariant={variant === "destructive" ? "destructive" : "primary"}
          onAction={() => {
            confirmed.current = true;
            setAsking(false);
            form.current?.requestSubmit();
          }}
        />
      )}
    </form>
  );
}
