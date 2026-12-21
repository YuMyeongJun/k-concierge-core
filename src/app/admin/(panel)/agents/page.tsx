import type { Metadata } from "next";
import { Suspense } from "react";
import { CopyButton } from "@/components/admin/CopyButton";
import { Banner, Card, CodeBlock, Collapsible, HStack, Heading, Link, MetadataList, MetadataListItem, Skeleton, Text, VStack } from "@/components/ui";
import { AGENT_SETUP_KO, agentSetupPrompt } from "@/lib/agent-kit";
import { requireAdmin } from "@/lib/auth";
import { AGENTS, AGENT_META } from "@/lib/domain";
import { automationEnabled } from "@/lib/env";

export const metadata: Metadata = { title: "에이전트 설정" };

export default function AgentsPage() {
  return (
    <Suspense fallback={<Skeleton height={480} />}>
      <Agents />
    </Suspense>
  );
}

/** One-time setup: the standing instructions to paste into each of the five AI apps. */
async function Agents() {
  await requireAdmin();

  return (
    <VStack gap={6}>
      <VStack gap={2}>
        <Link href="/admin">전체 요청</Link>
        <Heading level={1}>에이전트 설정</Heading>
        <Text color="secondary">
          오토파일럿(Claude API)을 켜면 이 설정은 필요 없습니다. AI 앱에 복사·붙여넣기로 운영할 때만 한 번 해 둡니다. 전화와 예약은 운영자가 직접 하므로 앱이 필요 없습니다. 각 앱에 아래 시스템 프롬프트를 붙여넣어 두면, 이후에는 요청 상세 화면의 티켓별 프롬프트만 복사해 보내면 됩니다.
          복사되는 내용에는 답변 형식(JSON 스키마)이 함께 들어 있습니다.
        </Text>
        {automationEnabled() && (
          <Banner
            status="success"
            title="오토파일럿이 켜져 있습니다. 이 화면에서 할 일은 없습니다."
            description="리서치, 견적, 플랜, 검수, 리마인더 일정은 요청이 들어오면 자동으로 처리됩니다. 아래 내용은 오토파일럿을 끄고 수동으로 운영할 때만 씁니다."
            collapsible={false}
          />
        )}
      </VStack>

      {AGENTS.map((agent, index) => {
        const meta = AGENT_META[agent];
        const setup = AGENT_SETUP_KO[agent];
        const prompt = agentSetupPrompt(agent);
        return (
          <Card key={agent} padding={4}>
            <VStack gap={3}>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Heading level={2}>
                  {index + 1}. {meta.nameKo} ({meta.name})
                </Heading>
                <Text color="secondary">{meta.roleKo}</Text>
              </HStack>
              <MetadataList>
                <MetadataListItem label="사용할 앱">{setup.app}</MetadataListItem>
                <MetadataListItem label="붙여넣는 곳">{setup.where}</MetadataListItem>
                <MetadataListItem label="참고">{setup.tools}</MetadataListItem>
                <MetadataListItem label="원본 파일">agents/{meta.dir}/system-prompt.md</MetadataListItem>
              </MetadataList>
              <HStack gap={2} wrap="wrap">
                <CopyButton text={prompt} label={`${meta.nameKo} 시스템 프롬프트 복사`} primary />
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  {prompt.length.toLocaleString("en-US")}자
                </Text>
              </HStack>
              <Collapsible trigger={<Text weight="medium">시스템 프롬프트 미리보기</Text>} defaultIsOpen={false}>
                <CodeBlock code={prompt} language="markdown" hasLanguageLabel={false} />
              </Collapsible>
            </VStack>
          </Card>
        );
      })}
    </VStack>
  );
}
