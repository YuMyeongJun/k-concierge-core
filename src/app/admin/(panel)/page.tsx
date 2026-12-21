import { Suspense } from "react";
import { AutoRefresh } from "@/components/admin/AutoRefresh";
import { OpForm } from "@/components/admin/OpForm";
import { Badge, Button, Card, ClickableCard, EmptyState, Grid, HStack, Heading, Link, Skeleton, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Text, VStack } from "@/components/ui";
import { taskTitleKo } from "@/lib/admin-ko";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { pilotMode } from "@/lib/env";
import {
  AGENTS,
  AGENT_META,
  BOARD_COLUMNS,
  CATEGORY_LABEL,
  REQUEST_STATUS_LABEL,
  TASK_STATUS_LABEL,
  formatKst,
  formatMoney,
  parseJson,
  type Category,
  type RequestStatus,
  type TaskStatus,
} from "@/lib/domain";

export default function AdminHome(props: PageProps<"/admin">) {
  return (
    <Suspense
      fallback={
        <VStack gap={4}>
          <Skeleton height={96} />
          <Skeleton height={360} />
        </VStack>
      }
    >
      <Board searchParams={props.searchParams} />
    </Suspense>
  );
}

const OPEN_TASK: TaskStatus[] = ["QUEUED", "NEEDS_APPROVAL", "DISPATCHED", "IN_PROGRESS", "NEEDS_INPUT", "FAILED"];

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 86_400_000);
}

async function Board({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  await requireAdmin();
  const { view } = await searchParams;
  const asList = view === "list";

  const since = daysAgo(30);
  const [requests, manualMessages, referrals] = await Promise.all([
    db.request.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { tasks: true } }),
    db.notification.count({ where: { status: { in: ["MANUAL", "FAILED"] } } }),
    db.requestEvent.findMany({ where: { type: "REFERRAL", createdAt: { gte: since } }, select: { message: true } }),
  ]);

  // Pilot numbers: what the trial run is meant to answer.
  const recent = requests.filter((request) => request.createdAt >= since && request.status !== "CANCELLED");
  const wentAhead = recent.filter((request) => request.paymentStatus === "PAID").length;
  const answered = recent.filter((request) => request.wouldPay != null);
  const byChannel = new Map<string, number>();
  for (const event of referrals) {
    const channel = event.message.replace(/^유입 경로: /, "");
    byChannel.set(channel, (byChannel.get(channel) ?? 0) + 1);
  }
  const pilotRows: [string, string][] = [
    ["접수된 요청", `${recent.length}건`],
    ["진행을 요청한 고객", `${wentAhead}건`],
    ["완료", `${recent.filter((request) => request.status === "DELIVERED" || request.status === "CLOSED").length}건`],
    ["유료였어도 이용 (응답 중)", `${answered.filter((request) => request.wouldPay === "YES").length} / ${answered.length}명`],
    ["유입 경로", [...byChannel.entries()].sort((left, right) => right[1] - left[1]).map(([channel, count]) => `${channel} ${count}`).join(", ") || "기록 없음"],
  ];

  const active = requests.filter((request) => !["CLOSED", "CANCELLED"].includes(request.status));
  const tasks = active.flatMap((request) => request.tasks.map((task) => ({ ...task, request })));
  const approvals = tasks.filter((task) => task.status === "NEEDS_APPROVAL");
  const blocked = tasks.filter((task) => task.status === "NEEDS_INPUT" || task.status === "FAILED");
  const stats: [string, number][] = [
    ["진행 중인 요청", active.length],
    ["내 승인 대기", approvals.length],
    ["확인이 필요한 에이전트", blocked.length],
    ["직접 보낼 메시지", manualMessages],
  ];

  return (
    <VStack gap={8}>
      <AutoRefresh />
      <Heading level={1}>요청 현황</Heading>

      <Grid columns={{ minWidth: 200, max: 4 }} gap={3}>
        {stats.map(([label, value]) => (
          <Card key={label} padding={4}>
            <VStack gap={1}>
              <Text type="supporting" color="secondary">
                {label}
              </Text>
              <Text type="display-2" hasTabularNumbers>
                {value}
              </Text>
            </VStack>
          </Card>
        ))}
      </Grid>

      <VStack gap={3}>
        <Heading level={2}>승인 대기열</Heading>
        {approvals.length === 0 ? (
          <Card>
            <EmptyState isCompact title="승인 대기 중인 작업이 없습니다" description="전화, 예약, 구매는 에이전트가 실행하기 전에 여기에 먼저 표시됩니다." />
          </Card>
        ) : (
          <Table hasHover>
            <TableHeader>
              <TableRow isHeaderRow>
                <TableHeaderCell>요청</TableHeaderCell>
                <TableHeaderCell>에이전트</TableHeaderCell>
                <TableHeaderCell>작업</TableHeaderCell>
                <TableHeaderCell>고객</TableHeaderCell>
                <TableHeaderCell>결제</TableHeaderCell>
                <TableHeaderCell>처리</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {approvals.map((task) => {
                const unpaid = task.requiresPayment && task.request.paymentStatus !== "PAID";
                const href = `/admin/requests/${task.request.id}#task-${task.id}`;
                return (
                  <TableRow key={task.id}>
                    <TableCell>
                      <HStack gap={2} vAlign="center">
                        <Link href={href}>{task.request.code}</Link>
                        {task.priority === "URGENT" && <Badge variant="error" label="긴급" />}
                      </HStack>
                    </TableCell>
                    <TableCell>{AGENT_META[task.agent as keyof typeof AGENT_META]?.nameKo ?? task.agent}</TableCell>
                    <TableCell>{taskTitleKo(task.title)}</TableCell>
                    <TableCell>{task.request.customerName}</TableCell>
                    <TableCell>{unpaid ? <Badge variant="warning" label="미결제" /> : <Badge variant="success" label="결제 완료" />}</TableCell>
                    <TableCell>
                      {unpaid ? (
                        <Button label="검토" size="sm" href={href} />
                      ) : (
                        <OpForm
                          intent="approve"
                          hidden={{ taskId: task.id }}
                          label="승인 및 실행"
                          variant="primary"
                          confirm={{ title: "승인하고 실행할까요?", description: `${task.request.customerName} 고객, ${taskTitleKo(task.title)}. 에이전트가 전화를 걸거나 예약을 진행할 수 있습니다.` }}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </VStack>

      <VStack gap={3}>
        <Heading level={2}>{asList ? "전체 요청" : "파이프라인"}</Heading>
        {requests.length === 0 ? (
          <Card>
            <EmptyState title="아직 요청이 없습니다" description="고객이 요청 화면에서 접수하면 여기에 나타납니다." />
          </Card>
        ) : asList ? (
          <Table hasHover density="compact">
            <TableHeader>
              <TableRow isHeaderRow>
                <TableHeaderCell>요청</TableHeaderCell>
                <TableHeaderCell>상태</TableHeaderCell>
                <TableHeaderCell>고객</TableHeaderCell>
                <TableHeaderCell>서비스</TableHeaderCell>
                <TableHeaderCell>이용일</TableHeaderCell>
                <TableHeaderCell>완료 티켓</TableHeaderCell>
                <TableHeaderCell>수수료</TableHeaderCell>
                <TableHeaderCell>접수</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {requests.map((request) => (
                <TableRow key={request.id}>
                  <TableCell>
                    <Link href={`/admin/requests/${request.id}`}>{request.code}</Link>
                  </TableCell>
                  <TableCell>
                    <Badge label={REQUEST_STATUS_LABEL[request.status as RequestStatus]?.ko ?? request.status} />
                  </TableCell>
                  <TableCell>{request.customerName}</TableCell>
                  <TableCell>{serviceNames(request.categories)}</TableCell>
                  <TableCell>{request.serviceDate ? formatKst(request.serviceDate, request.serviceHasTime, "ko") : "미정"}</TableCell>
                  <TableCell>
                    {request.tasks.filter((task) => task.status === "DONE").length} of {request.tasks.length}
                  </TableCell>
                  <TableCell>
                    {formatMoney(request.quoteAmountCents, request.quoteCurrency)}
                    {request.paymentStatus === "PAID" ? " paid" : ""}
                  </TableCell>
                  <TableCell>{formatKst(request.createdAt, true, "ko")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <div className="grid grid-flow-col auto-cols-[minmax(220px,1fr)] gap-3 overflow-x-auto pb-2">
            {BOARD_COLUMNS.map((column) => {
              const cards = active.filter((request) => request.status === column);
              return (
                <VStack key={column} gap={2} as="section">
                  <HStack gap={2} vAlign="center">
                    <Heading level={3}>{REQUEST_STATUS_LABEL[column].ko}</Heading>
                    <Badge label={cards.length} />
                  </HStack>
                  {cards.map((request) => {
                    const waiting = request.tasks.filter((task) => task.status === "NEEDS_APPROVAL").length;
                    const stuck = request.tasks.filter((task) => task.status === "NEEDS_INPUT" || task.status === "FAILED").length;
                    const done = request.tasks.filter((task) => task.status === "DONE").length;
                    return (
                      <ClickableCard key={request.id} href={`/admin/requests/${request.id}`} label={`${request.code}, ${request.customerName}`} padding={3}>
                        <VStack gap={1}>
                          <Text weight="semibold" hasTabularNumbers>
                            {request.code}
                          </Text>
                          <Text>{request.customerName}</Text>
                          <Text type="supporting" color="secondary">
                            {serviceNames(request.categories)}
                          </Text>
                          <Text type="supporting" color="secondary" hasTabularNumbers>
                            티켓 {request.tasks.length}개 중 {done}개 완료
                          </Text>
                          <HStack gap={1} wrap="wrap" paddingBlockStart={1}>
                            {request.urgency === "URGENT" && <Badge variant="error" label="긴급" />}
                            {waiting > 0 && <Badge variant="warning" label={`승인 대기 ${waiting}`} />}
                            {stuck > 0 && <Badge variant="error" label={`확인 필요 ${stuck}`} />}
                            {request.paymentStatus === "PAID" && <Badge variant="success" label="결제 완료" />}
                          </HStack>
                        </VStack>
                      </ClickableCard>
                    );
                  })}
                  {cards.length === 0 && (
                    <Text type="supporting" color="secondary">
                      없음
                    </Text>
                  )}
                </VStack>
              );
            })}
          </div>
        )}
      </VStack>

      {pilotMode() && (
        <VStack gap={3}>
          <Heading level={2}>시범 운영 지표 (최근 30일)</Heading>
          <Table>
            <TableBody>
              {pilotRows.map(([label, value]) => (
                <TableRow key={label}>
                  <TableCell>{label}</TableCell>
                  <TableCell>{value}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </VStack>
      )}

      <VStack gap={3}>
        <Heading level={2}>에이전트별 작업량</Heading>
        <Table density="compact">
          <TableHeader>
            <TableRow isHeaderRow>
              <TableHeaderCell>에이전트</TableHeaderCell>
              {OPEN_TASK.map((status) => (
                <TableHeaderCell key={status}>{TASK_STATUS_LABEL[status].ko}</TableHeaderCell>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {AGENTS.map((agent) => (
              <TableRow key={agent}>
                <TableCell scope="row">
                  <Text weight="semibold">{AGENT_META[agent].nameKo}</Text> <Text color="secondary">{AGENT_META[agent].roleKo}</Text>
                </TableCell>
                {OPEN_TASK.map((status) => (
                  <TableCell key={status}>{tasks.filter((task) => task.agent === agent && task.status === status).length}</TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </VStack>
    </VStack>
  );
}

function serviceNames(categories: string): string {
  return parseJson<Category[]>(categories, ["GENERAL"])
    .map((category) => CATEGORY_LABEL[category]?.ko ?? category)
    .join(", ");
}
