"use client";

import { Button } from "@astryxdesign/core/Button";
import { VStack } from "@astryxdesign/core/Stack";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useActionState, useState } from "react";
import { signIn, type ActionState } from "../actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(signIn, null);
  const [password, setPassword] = useState("");

  return (
    <form action={action}>
      <VStack gap={4}>
        <TextInput
          label="비밀번호"
          type="password"
          htmlName="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          isRequired
          status={state && !state.ok ? { type: "error", message: state.message } : undefined}
        />
        <Button label="로그인" type="submit" variant="primary" size="lg" width="100%" isLoading={pending} />
      </VStack>
    </form>
  );
}
