"use client";

import { HStack, VStack } from "@astryxdesign/core/Stack";
import { TextArea } from "@astryxdesign/core/TextArea";
import { useState } from "react";
import { OpForm } from "./OpForm";

/** The briefing draft. Save and send act on the text currently in the editor. */
export function BriefingEditor({ requestId, initial, canSend, recipient }: { requestId: string; initial: string; canSend: boolean; recipient: string }) {
  const [text, setText] = useState(initial);

  return (
    <VStack gap={3}>
      <TextArea label="브리핑 메시지 (고객에게 고객 언어로 발송)" isLabelHidden rows={14} maxLength={8000} value={text} onChange={setText} />
      <HStack gap={2} wrap="wrap" vAlign="start">
        {canSend && (
          <OpForm
            intent="sendBriefing"
            hidden={{ requestId, briefing: text }}
            label="브리핑 발송"
            variant="primary"
            confirm={{ title: "이 브리핑을 발송할까요?", description: `${recipient}(으)로 발송되고 요청이 완료 처리됩니다.` }}
          />
        )}
        <OpForm intent="saveBriefing" hidden={{ requestId, briefing: text }} label="초안 저장" />
        <OpForm
          intent="regenBriefing"
          hidden={{ requestId }}
          label="결과로 다시 만들기"
          variant="ghost"
          confirm={{ title: "초안을 바꿀까요?", description: "현재 내용이 티켓 결과로 만든 새 초안으로 바뀝니다." }}
        />
      </HStack>
    </VStack>
  );
}
