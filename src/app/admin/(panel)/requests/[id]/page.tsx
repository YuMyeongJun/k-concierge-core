import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/admin/AutoRefresh";
import { BriefingEditor } from "@/components/admin/BriefingEditor";
import { CopyButton } from "@/components/admin/CopyButton";
import { FormCheck, FormNumber, FormText, FormTextArea } from "@/components/admin/fields";
import { OpForm } from "@/components/admin/OpForm";
import { PlanEditor } from "@/components/admin/PlanEditor";
import { QuoteEditor } from "@/components/admin/QuoteEditor";
import { Badge, Banner, Button, Card, CodeBlock, Collapsible, Divider, EmptyState, HStack, Heading, Link, MetadataList, MetadataListItem, Skeleton, Step, Stepper, Text, VStack } from "@/components/ui";
import { GUIDE_STEPS, operatorGuide } from "@/lib/operator-guide";
import { withSetup } from "@/lib/agent-kit";
import { ACTOR_KO, FALLBACK_KO, PAYMENT_STATUS_KO, SOURCE_KO, STAGE_NAME_KO, taskTitleKo } from "@/lib/admin-ko";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  AGENT_META,
  CATEGORY_LABEL,
  CONTACT_LABEL,
  LANGUAGE_LABEL,
  PLAN_LABEL_KO,
  REQUEST_STATUS_LABEL,
  TASK_STATUS_LABEL,
  formatKst,
  formatMoney,
  parseJson,
  type AgentCode,
  type Category,
  type ContactChannel,
  type Language,
  type Plan,
  type QuoteLineItem,
  type RequestStatus,
  type TaskStatus,
} from "@/lib/domain";
import { assistantApproves, autopilotAutoSend, autopilotEnabled, trackingUrl } from "@/lib/env";
import { buildAgentInput, buildAgentPrompt } from "@/lib/orchestrator/prompts";
import { nextRequestStatuses } from "@/lib/orchestrator/state-machine";

export default function RequestDetailPage(props: PageProps<"/admin/requests/[id]">) {
  return (
    <Suspense
      fallback={
        <VStack gap={4}>
          <Skeleton height={56} />
          <Skeleton height={480} />
        </VStack>
      }
    >
      <Detail params={props.params} />
    </Suspense>
  );
}

const kst = (date: Date | string | null | undefined, withTime = true) => formatKst(date, withTime, "ko");

type BadgeVariant = "neutral" | "info" | "success" | "warning" | "error";
const TASK_BADGE: Partial<Record<TaskStatus, BadgeVariant>> = {
  NEEDS_APPROVAL: "warning",
  DISPATCHED: "info",
  IN_PROGRESS: "info",
  NEEDS_INPUT: "error",
  FAILED: "error",
  DONE: "success",
};

/** A link that opens the customer's own channel with the message ready, for sending by hand. */
function handoffLink(channel: string, recipient: string, subject: string | null, body: string): string | null {
  if (channel === "WHATSAPP") return `https://wa.me/${recipient.replace(/\D/g, "")}?text=${encodeURIComponent(body)}`;
  if (channel === "EMAIL") return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject ?? "")}&body=${encodeURIComponent(body)}`;
  if (channel === "INSTAGRAM") return `https://ig.me/m/${encodeURIComponent(recipient.replace(/^@/, ""))}`;
  return null;
}

function Prose({ children }: { children: string }) {
  return (
    <Text as="p" display="block">
      <span className="whitespace-pre-wrap break-words">{children}</span>
    </Text>
  );
}

async function Detail({ params }: Pick<PageProps<"/admin/requests/[id]">, "params">) {
  await requireAdmin();
  const { id } = await params;

  const request = await db.request.findUnique({
    where: { id },
    include: {
      tasks: { orderBy: [{ stage: "asc" }, { createdAt: "asc" }] },
      events: { orderBy: { createdAt: "desc" }, take: 60 },
      notifications: { orderBy: { createdAt: "desc" } },
      payments: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!request) notFound();

  const status = request.status as RequestStatus;
  const categories = parseJson<Category[]>(request.categories, ["GENERAL"]);
  const lineItems = parseJson<QuoteLineItem[]>(request.quoteLineItems, []);
  const paid = request.paymentStatus === "PAID";
  const tracking = trackingUrl(request.publicToken);
  const now = new Date();
  const stages = [...new Set(request.tasks.map((task) => task.stage))];
  const moves = nextRequestStatuses(status).filter((next) => next !== "PAID" && next !== "DELIVERED" && next !== "REVIEW");
  const closed = status === "CANCELLED" || status === "CLOSED";
  const guide = operatorGuide({
    status,
    paid,
    planSent: request.planSentAt != null,
    hasPlanDraft: Boolean(request.planDraft?.trim()),
    briefingSent: request.briefingStatus === "SENT",
    unsentMessages: request.notifications.filter((notification) => notification.status === "MANUAL").length,
    autopilot: autopilotEnabled(),
    autoSend: autopilotAutoSend(),
    tasks: request.tasks,
  });
  // How each researched venue takes bookings (CatchTable, Naver, phone only), for the execution guide.
  const bookingChannels = new Map<string, string>();
  for (const task of request.tasks) {
    if (task.agent !== "GROK" || task.status !== "DONE") continue;
    for (const track of parseJson<{ tracks?: { findings?: { name?: string; bookingChannel?: string | null }[] }[] }>(task.result, {}).tracks ?? []) {
      for (const finding of track.findings ?? []) if (finding.name && finding.bookingChannel) bookingChannels.set(finding.name, finding.bookingChannel);
    }
  }
  const channelName = CONTACT_LABEL[request.contactChannel as ContactChannel] ?? request.contactChannel;

  return (
    <VStack gap={6}>
      <AutoRefresh />
      <VStack gap={2}>
        <Link href="/admin">전체 요청</Link>
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Heading level={1}>{request.code}</Heading>
          <Badge variant="info" label={REQUEST_STATUS_LABEL[status].ko} />
          {status !== "PAID" && <Badge variant={paid ? "success" : "warning"} label={paid ? "결제 완료" : request.paymentStatus === "PENDING" ? "결제 진행 중" : "미결제"} />}
          {request.urgency === "URGENT" && <Badge variant="error" label="긴급" />}
          <HStack gap={2} wrap="wrap" className="ml-auto">
            {moves.map((next) => (
              <OpForm
                key={next}
                intent="status"
                hidden={{ requestId: request.id, to: next }}
                label={next === "CANCELLED" ? "요청 취소" : `${REQUEST_STATUS_LABEL[next].ko} 단계로 변경`}
                variant={next === "CANCELLED" ? "destructive" : "secondary"}
                confirm={next === "CANCELLED" ? { title: "이 요청을 취소할까요?", description: "열려 있는 티켓도 모두 취소됩니다." } : undefined}
              />
            ))}
          </HStack>
        </HStack>
      </VStack>

      <Card padding={4}>
        <VStack gap={4}>
          <Stepper activeStep={guide.step} label="요청 처리 단계">
            {GUIDE_STEPS.map((label, index) => (
              <Step key={label} step={index} label={label} />
            ))}
          </Stepper>
          <HStack gap={3} vAlign="center" wrap="wrap">
            <Badge variant={guide.kind === "do" ? "warning" : guide.kind === "wait" ? "info" : "success"} label={guide.kind === "do" ? "지금 할 일" : guide.kind === "wait" ? "기다리는 중" : "완료"} />
            <VStack gap={0.5}>
              <Text weight="semibold" size="lg">
                {guide.title}
              </Text>
              <Text color="secondary">{guide.detail}</Text>
            </VStack>
            {guide.anchor && guide.action && <Button label={guide.action} href={`#${guide.anchor}`} variant="primary" className="ml-auto" />}
          </HStack>
        </VStack>
      </Card>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <VStack gap={6}>
          <VStack gap={4}>
            <span id="section-tickets" className="scroll-mt-24" />
            <Heading level={2}>에이전트 티켓</Heading>
            {autopilotEnabled() ? (
              <Card variant="muted" padding={3}>
                <HStack gap={3} vAlign="center" wrap="wrap">
                  <Badge variant="success" label="오토파일럿 켜짐" />
                  <Text type="supporting" color="secondary">
                    듀엣, 스카우트, 뮤즈, 닷 티켓은 Claude API가 자동으로 실행합니다{autopilotAutoSend() ? ". 무료 플랜과 최종 브리핑도 자동 발송됩니다" : ". 고객 발송은 직접 확인 후 누릅니다"}. {assistantApproves() ? "결제된 식당 예약 전화는 AI 비서가 검토해 승인하고 연결된 실행 도구로 보냅니다. 나머지는 운영자가 직접 합니다." : "전화와 예약은 운영자가 직접 실행합니다."}
                  </Text>
                  {!closed && <OpForm intent="autopilot" hidden={{ requestId: request.id }} label="지금 실행" size="sm" />}
                </HStack>
              </Card>
            ) : (
              <Banner status="info" title="오토파일럿이 꺼져 있습니다" description="서버에 ANTHROPIC_API_KEY 를 설정하면 듀엣, 스카우트, 뮤즈, 닷 티켓과 무료 플랜 발송이 자동으로 진행됩니다. 지금은 아래 안내대로 직접 실행하세요." collapsible={false} />
            )}
            <Text color="secondary">
              프롬프트를 복사해 해당 AI 앱에 붙여넣고, 돌아온 JSON을 같은 티켓의 답변 붙여넣기에 넣으세요. 앱에 시스템 프롬프트를 아직 넣지 않았다면 <Link href="/admin/agents">에이전트 설정</Link>에서 먼저 복사하거나, 지침 포함 복사로 새 대화에 한 번에 보내세요.
            </Text>
            {stages.map((stage) => (
              <VStack key={stage} gap={3}>
                <Heading level={3}>
                  {stage}. {STAGE_NAME_KO[stage] ?? "기타"}
                </Heading>
                {request.tasks
                  .filter((task) => task.stage === stage)
                  .map((task) => {
                    const taskStatus = task.status as TaskStatus;
                    const meta = AGENT_META[task.agent as AgentCode];
                    const agentName = meta?.nameKo ?? task.agent;
                    const prompt = buildAgentPrompt({ request, task, siblings: request.tasks, trackingUrl: tracking, now });
                    const unpaid = task.requiresPayment && !paid;
                    const taskParams = parseJson<{ target?: { name?: string; phone?: string; url?: string }; spendLimitKrw?: number }>(task.params, {});
                    const open = taskStatus !== "DONE" && taskStatus !== "CANCELLED";
                    const awaiting = taskStatus === "NEEDS_APPROVAL";
                    const byOperator = task.agent === "PICKLE";
                    const exec = byOperator
                      ? (buildAgentInput({ request, task, siblings: request.tasks, trackingUrl: tracking, now }).params as {
                          target?: { name?: string | null; phone?: string | null; url?: string | null };
                          callScriptKo?: string;
                          fallbackOptions?: string[];
                          spendLimitKrw?: number;
                        })
                      : null;
                    const channel = exec?.target?.name ? bookingChannels.get(exec.target.name) : undefined;
                    return (
                      <Card key={task.id} padding={4}>
                        <VStack gap={3}>
                          <HStack gap={2} vAlign="center" wrap="wrap">
                            <span id={`task-${task.id}`} className="scroll-mt-24" />
                            <Text weight="semibold" size="lg">
                              {agentName}
                            </Text>
                            <Text color="secondary">{meta?.roleKo}</Text>
                            <Badge variant={TASK_BADGE[taskStatus] ?? "neutral"} label={TASK_STATUS_LABEL[taskStatus]?.ko ?? task.status} />
                            {task.priority === "URGENT" && <Badge variant="error" label="긴급" />}
                            {task.requiresApproval && <Badge label={task.approvedAt ? `승인 ${kst(task.approvedAt)}` : "민감 작업"} />}
                          </HStack>
                          <Text>{taskTitleKo(task.title)}</Text>
                          {task.resultSummary && (
                            <Card variant="muted" padding={3}>
                              <Text>{task.resultSummary}</Text>
                            </Card>
                          )}
                          {task.needsOperator && <Banner status="error" title="운영자 확인 필요" description={task.needsOperator} collapsible={false} />}

                          {task.agent === "PICKLE" && awaiting && (
                            <Card variant="muted" padding={3}>
                              <OpForm intent="execDetails" hidden={{ taskId: task.id }} label="실행 정보 저장">
                                <Text type="supporting" color="secondary">
                                  연락할 곳과 쓸 수 있는 금액을 정합니다. 비워 두면 리서치의 1순위 후보가 대상이 됩니다. 승인은 여기 적힌 내용에만 적용됩니다.
                                </Text>
                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                  <FormText name="targetName" label="업체명" defaultValue={taskParams.target?.name ?? ""} maxLength={120} />
                                  <FormText name="targetPhone" label="전화번호" type="tel" defaultValue={taskParams.target?.phone ?? ""} maxLength={40} />
                                  <FormText name="targetUrl" label="웹사이트" type="url" defaultValue={taskParams.target?.url ?? ""} maxLength={300} />
                                  <FormNumber name="spendLimitKrw" label="지출 한도 (원)" defaultValue={taskParams.spendLimitKrw ?? 0} step={1000} />
                                </div>
                              </OpForm>
                            </Card>
                          )}

                          {byOperator && open && exec && (
                            <Card variant="muted" padding={3}>
                              <VStack gap={2}>
                                <Text weight="semibold">실행 안내</Text>
                                <Text type="supporting" color="secondary">
                                  {awaiting ? "승인하면 이 작업을 직접 진행합니다. 온라인 예약이 되는 곳은 그쪽으로 먼저 예약하고, 전화는 아래 스크립트를 그대로 읽으면 됩니다." : "아래 내용대로 직접 전화하거나 예약한 뒤 결과를 기록하세요."}
                                </Text>
                                <MetadataList>
                                  <MetadataListItem label="대상">{exec.target?.name ?? "리서치 결과에서 직접 고르세요"}</MetadataListItem>
                                  <MetadataListItem label="전화">{exec.target?.phone ? <Link href={`tel:${exec.target.phone}`}>{exec.target.phone}</Link> : "확인 필요"}</MetadataListItem>
                                  {exec.target?.url && (
                                    <MetadataListItem label="웹사이트">
                                      <Link href={exec.target.url} target="_blank" rel="noreferrer">
                                        {exec.target.url}
                                      </Link>
                                    </MetadataListItem>
                                  )}
                                  {channel && <MetadataListItem label="예약 방법">{channel}</MetadataListItem>}
                                  <MetadataListItem label="지출 한도">{exec.spendLimitKrw ? `${exec.spendLimitKrw.toLocaleString("ko-KR")}원` : "없음 (결제·예약금 불가)"}</MetadataListItem>
                                  {(exec.fallbackOptions?.length ?? 0) > 0 && <MetadataListItem label="안 될 때 대안">{exec.fallbackOptions!.map((option) => FALLBACK_KO[option] ?? option).join(" / ")}</MetadataListItem>}
                                </MetadataList>
                                {exec.callScriptKo && (
                                  <>
                                    <Text>{exec.callScriptKo}</Text>
                                    <HStack gap={2}>
                                      <CopyButton text={exec.callScriptKo} label="통화 스크립트 복사" />
                                    </HStack>
                                  </>
                                )}
                              </VStack>
                            </Card>
                          )}
                          {byOperator && open && !awaiting && (
                            <OpForm intent="execResult" hidden={{ taskId: task.id }} label="결과 기록" variant="primary">
                              <FormTextArea
                                name="note"
                                label="결과 (고객 안내문에 그대로 들어갑니다. 고객의 언어로 적으세요)"
                                isLabelHidden={false}
                                rows={3}
                                placeholder="예: OO식당 12월 23일 19:00 2인 룸 예약 확정. 예약금 없음, 취소는 전날까지."
                              />
                              <FormText name="contact" label="통화한 직원 이름이나 예약번호 (있으면)" maxLength={120} />
                              <FormCheck name="failed" label="진행하지 못했습니다 (실패로 기록)" />
                            </OpForm>
                          )}

                          {taskStatus === "NEEDS_INPUT" && !byOperator && (
                            <OpForm intent="answer" hidden={{ taskId: task.id }} label={autopilotEnabled() ? "답변하고 다시 실행" : "답변 저장하고 대기열로"} variant="primary">
                              <FormTextArea name="answer" label="확인한 내용 (에이전트에게 그대로 전달됩니다)" isLabelHidden={false} rows={2} placeholder="날짜는 12월 25일 금요일이 맞습니다. 고객 확인 완료." />
                            </OpForm>
                          )}

                          <HStack gap={2} wrap="wrap" vAlign="start">
                            {open && !byOperator && <CopyButton text={prompt} label={`${agentName} 프롬프트 복사`} primary={!awaiting} />}
                            {open && !byOperator && !awaiting && meta && <CopyButton text={withSetup(task.agent as AgentCode, prompt)} label="지침 포함 복사" />}
                            {awaiting && !closed && (
                              <OpForm
                                intent="approve"
                                hidden={{ taskId: task.id }}
                                label={byOperator ? "승인하고 실행 시작" : "승인 및 실행"}
                                variant="primary"
                                confirm={byOperator ? { title: "이 작업을 실행할까요?", description: "고객을 대신해 전화하거나 예약합니다. 지출은 설정한 한도까지만 가능합니다." } : { title: `${agentName}에게 실행을 맡길까요?`, description: "전화를 걸거나 예약을 하고, 설정한 한도까지 지출할 수 있습니다." }}
                              >
                                {unpaid && <FormCheck name="overrideUnpaid" label="고객이 아직 진행을 요청하지 않았습니다. 그래도 진행합니다." />}
                              </OpForm>
                            )}
                            {(taskStatus === "QUEUED" || taskStatus === "NEEDS_INPUT") && <OpForm intent="dispatch" hidden={{ taskId: task.id }} label="지시 완료로 표시" />}
                            {taskStatus === "FAILED" && <OpForm intent="retry" hidden={{ taskId: task.id }} label="다시 시도" />}
                            {open && taskStatus !== "FAILED" && (
                              <OpForm
                                intent="cancelTask"
                                hidden={{ taskId: task.id }}
                                label="티켓 취소"
                                variant="ghost"
                                confirm={{ title: "이 티켓을 취소할까요?", description: `${agentName}이(가) 이 작업을 하지 않습니다.` }}
                              />
                            )}
                          </HStack>

                          {open && (
                            <Collapsible trigger={<Text weight="medium">{byOperator ? "작업 지시서 전문 (다른 사람이나 도구에 맡길 때)" : "프롬프트 미리보기"}</Text>} defaultIsOpen={false}>
                              <CodeBlock code={prompt} language="markdown" hasLanguageLabel={false} />
                            </Collapsible>
                          )}
                          {open && !awaiting && !byOperator && (
                            <Collapsible trigger={<Text weight="medium">에이전트 답변 붙여넣기</Text>} defaultIsOpen={false}>
                              <OpForm intent="manualResult" hidden={{ taskId: task.id }} label="결과 기록">
                                <FormTextArea name="reply" label={`${agentName}의 답변`} rows={6} placeholder='{"taskId":"…","agent":"…","status":"DONE","summary":"…","result":{}}' />
                              </OpForm>
                            </Collapsible>
                          )}
                          {task.result && (
                            <Collapsible trigger={<Text weight="medium">결과 데이터</Text>} defaultIsOpen={false}>
                              <CodeBlock code={JSON.stringify(parseJson<unknown>(task.result, task.result), null, 2)} language="json" hasLanguageLabel={false} />
                            </Collapsible>
                          )}
                        </VStack>
                      </Card>
                    );
                  })}
              </VStack>
            ))}
          </VStack>

          <VStack gap={3}>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <span id="section-plan" className="scroll-mt-24" />
              <Heading level={2}>무료 플랜</Heading>
              <Badge variant={request.planSentAt ? "success" : "warning"} label={request.planSentAt ? `발송 ${kst(request.planSentAt)}` : "미발송"} />
            </HStack>
            <Text color="secondary">
              결제 전에 고객이 무료로 받는 결과물입니다. 1단계 리서치가 끝나면 초안을 만들어 다듬은 뒤 견적과 함께 보내세요. 고객 페이지에 그대로 표시됩니다.
            </Text>
            <PlanEditor
              key={request.planDraft ?? "empty"}
              requestId={request.id}
              initial={request.planDraft ?? ""}
              canSend={!paid && !closed}
              sent={request.planSentAt != null}
              recipient={`${request.customerName} 고객의 ${channelName}`}
              fee={formatMoney(request.quoteAmountCents, request.quoteCurrency)}
            />
          </VStack>

          <VStack gap={3}>
            <span id="section-briefing" className="scroll-mt-24" />
            <Heading level={2}>최종 브리핑</Heading>
            {request.briefingStatus === "SENT" ? (
              <Card padding={4}>
                <VStack gap={3}>
                  <Badge variant="success" label={`발송 ${kst(request.briefingSentAt)}`} />
                  <Prose>{request.briefingDraft ?? ""}</Prose>
                </VStack>
              </Card>
            ) : (
              <>
                <Text color="secondary">
                  {status === "REVIEW"
                    ? "초안을 티켓 결과와 대조해 수정한 뒤 발송하세요. 발송하면 요청이 완료 처리됩니다."
                    : "기획, 리서치, 실행 티켓이 끝나면 초안이 준비됩니다. 미리 작성할 수 있고, 요청이 검수 단계가 되면 발송할 수 있습니다."}
                </Text>
                <BriefingEditor
                  key={request.briefingDraft ?? "empty"}
                  requestId={request.id}
                  initial={request.briefingDraft ?? ""}
                  canSend={status === "REVIEW"}
                  recipient={`${request.customerName} 고객의 ${channelName}`}
                />
              </>
            )}
          </VStack>

          <VStack gap={3}>
            <span id="section-messages" className="scroll-mt-24" />
            <Heading level={2}>고객에게 보내는 메시지</Heading>
            {request.notifications.length === 0 ? (
              <Card>
                <EmptyState isCompact title="아직 메시지가 없습니다" />
              </Card>
            ) : (
              request.notifications.map((notification) => {
                const link = handoffLink(notification.channel, notification.recipient, notification.subject, notification.body);
                const sent = notification.status === "SENT";
                const channel = CONTACT_LABEL[notification.channel as ContactChannel] ?? notification.channel;
                return (
                  <Card key={notification.id} padding={4}>
                    <VStack gap={3}>
                      <HStack gap={2} vAlign="center" wrap="wrap">
                        <Text weight="semibold">{notification.subject ?? notification.kind}</Text>
                        <Badge
                          variant={sent ? "success" : notification.status === "FAILED" ? "error" : "warning"}
                          label={sent ? `발송 ${kst(notification.sentAt)}` : notification.status === "FAILED" ? "발송 실패" : "직접 발송 필요"}
                        />
                        <Text type="supporting" color="secondary">
                          {channel}, {notification.recipient}
                        </Text>
                      </HStack>
                      {notification.error && <Banner status="error" title={notification.error} collapsible={false} />}
                      <Collapsible trigger={<Text weight="medium">메시지 내용</Text>} defaultIsOpen={false}>
                        <Prose>{notification.body}</Prose>
                      </Collapsible>
                      {!sent && (
                        <HStack gap={2} wrap="wrap" vAlign="start">
                          <CopyButton text={notification.body} label="메시지 복사" />
                          {link && <Button label={`${channel} 열기`} size="sm" href={link} target="_blank" rel="noreferrer" />}
                          <OpForm intent="notifSent" hidden={{ notificationId: notification.id }} label="발송 완료로 표시" />
                          <OpForm intent="notifRetry" hidden={{ notificationId: notification.id }} label="자동 발송 재시도" variant="ghost" />
                        </HStack>
                      )}
                    </VStack>
                  </Card>
                );
              })
            )}
          </VStack>
        </VStack>

        <VStack gap={4}>
          <Card padding={4}>
            <VStack gap={3}>
              <Heading level={2}>고객과 요청</Heading>
              <MetadataList>
                <MetadataListItem label="이름">{request.customerName}</MetadataListItem>
                <MetadataListItem label="연락처">
                  {channelName}: {request.contactHandle}
                </MetadataListItem>
                <MetadataListItem label="언어">{LANGUAGE_LABEL[request.language as Language] ?? request.language}</MetadataListItem>
                <MetadataListItem label="서비스">{categories.map((category) => CATEGORY_LABEL[category].ko).join(", ")}</MetadataListItem>
                <MetadataListItem label="이용일">{request.serviceDate ? kst(request.serviceDate, request.serviceHasTime) : "미정"}</MetadataListItem>
                <MetadataListItem label="인원">{request.partySize ?? "미정"}</MetadataListItem>
                <MetadataListItem label="예산">
                  {request.budgetAmount != null ? `${request.budgetAmount.toLocaleString("en-US")} ${request.budgetCurrency}` : "미정"}
                </MetadataListItem>
                <MetadataListItem label="지역">{request.location ?? "미정"}</MetadataListItem>
                <MetadataListItem label="요금제">{PLAN_LABEL_KO[request.plan as Plan] ?? request.plan}</MetadataListItem>
                <MetadataListItem label="유입">{SOURCE_KO[request.source] ?? request.source}</MetadataListItem>
                <MetadataListItem label="접수">{kst(request.createdAt)}</MetadataListItem>
                {request.wouldPay && <MetadataListItem label="지불 의사 (시범)">{request.wouldPay === "YES" ? "유료였어도 이용" : "유료면 이용 안 함"}</MetadataListItem>}
                <MetadataListItem label="개인정보 동의">{request.privacyConsentAt ? kst(request.privacyConsentAt) : "폼 동의 없음 (DM·직접 등록)"}</MetadataListItem>
              </MetadataList>
              <Card variant="muted" padding={3}>
                <Prose>{request.message}</Prose>
              </Card>
              <HStack gap={2} wrap="wrap">
                <CopyButton text={tracking} label="고객 링크 복사" />
                <Button label="고객 페이지 열기" size="sm" href={`/r/${request.publicToken}`} target="_blank" rel="noreferrer" />
              </HStack>
            </VStack>
          </Card>

          <Card padding={4}>
            <VStack gap={3}>
              <Heading level={2}>견적과 결제</Heading>
              <QuoteEditor key={request.quoteLineItems} requestId={request.id} initial={lineItems} locked={paid || closed} />
              {!paid && !closed && (
                <Text type="supporting" color="secondary">
                  견적은 무료 플랜과 함께 발송됩니다. 고객은 플랜을 본 뒤 실행을 원할 때만 결제합니다.
                </Text>
              )}
              {request.payments.length > 0 && (
                <>
                  <Divider />
                  <MetadataList>
                    {request.payments.map((payment) => (
                      <MetadataListItem key={payment.id} label={payment.provider === "MOCK" ? "모의 결제" : payment.provider === "PILOT" ? "시범 운영 (무료)" : "Stripe"}>
                        {formatMoney(payment.amountCents, payment.currency)}, {PAYMENT_STATUS_KO[payment.status] ?? payment.status}
                        {payment.paidAt ? `, ${kst(payment.paidAt)}` : ""}
                      </MetadataListItem>
                    ))}
                  </MetadataList>
                </>
              )}
            </VStack>
          </Card>

          <Card padding={4}>
            <VStack gap={3}>
              <Heading level={2}>운영자 메모</Heading>
              <OpForm intent="notes" hidden={{ requestId: request.id }} label="메모 저장">
                <FormTextArea name="notes" label="메모" rows={4} defaultValue={request.operatorNotes ?? ""} />
              </OpForm>
            </VStack>
          </Card>

          <Card padding={4}>
            <VStack gap={3}>
              <Heading level={2}>타임라인</Heading>
              <VStack gap={3}>
                {request.events.map((event) => (
                  <VStack key={event.id} gap={0.5}>
                    <HStack hAlign="between" gap={2}>
                      <Text type="supporting" color="secondary" hasTabularNumbers>
                        {kst(event.createdAt)}
                      </Text>
                      <Text type="supporting" color="secondary">
                        {ACTOR_KO[event.actor] ?? event.actor}
                      </Text>
                    </HStack>
                    <Text>{event.message}</Text>
                  </VStack>
                ))}
              </VStack>
            </VStack>
          </Card>
        </VStack>
      </div>
    </VStack>
  );
}
