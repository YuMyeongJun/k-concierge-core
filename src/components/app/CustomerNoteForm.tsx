"use client";

import { Button } from "@astryxdesign/core/Button";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { TextArea } from "@astryxdesign/core/TextArea";
import { useState, useTransition } from "react";

/** The customer's message box on their request page. */
export function CustomerNoteForm({ token, label, send, action }: { token: string; label: string; send: string; action: (formData: FormData) => Promise<void> }) {
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();

  function submit() {
    if (note.trim().length < 2) return;
    const data = new FormData();
    data.set("token", token);
    data.set("note", note);
    start(async () => {
      await action(data);
      setNote("");
    });
  }

  return (
    <VStack gap={3}>
      <TextArea label={label} isLabelHidden rows={3} maxLength={1000} value={note} onChange={setNote} />
      <HStack>
        <Button label={send} clickAction={submit} isDisabled={pending || note.trim().length < 2} />
      </HStack>
    </VStack>
  );
}
