"use client";

import { HStack, VStack } from "@astryxdesign/core/Stack";
import { TextArea } from "@astryxdesign/core/TextArea";
import { useState } from "react";
import { OpForm } from "./OpForm";

/** The free plan the customer reads before paying. Save and send act on the text in the editor. */
export function PlanEditor({ requestId, initial, canSend, sent, recipient, fee }: { requestId: string; initial: string; canSend: boolean; sent: boolean; recipient: string; fee: string }) {
  const [text, setText] = useState(initial);

  return (
    <VStack gap={3}>
      <TextArea label="무료 플랜 (고객에게 고객 언어로 발송)" isLabelHidden rows={12} maxLength={8000} value={text} onChange={setText} />
      <HStack gap={2} wrap="wrap" vAlign="start">
        {canSend && (
          <OpForm
            intent="sendQuote"
            hidden={{ requestId, plan: text }}
            label={sent ? "플랜과 견적 다시 발송" : "무료 플랜과 견적 발송"}
            variant="primary"
            confirm={{ title: "무료 플랜을 발송할까요?", description: `${recipient}(으)로 플랜과 견적 ${fee}이(가) 발송됩니다. 고객은 플랜을 무료로 보고, 실행을 원할 때만 결제합니다.` }}
          />
        )}
        <OpForm intent="savePlan" hidden={{ requestId, plan: text }} label={sent ? "수정 내용 저장" : "초안 저장"} />
        <OpForm
          intent="regenPlan"
          hidden={{ requestId }}
          label="리서치 결과로 만들기"
          variant="ghost"
          confirm={{ title: "플랜을 바꿀까요?", description: "현재 내용이 완료된 리서치 결과로 만든 새 초안으로 바뀝니다." }}
        />
      </HStack>
    </VStack>
  );
}
