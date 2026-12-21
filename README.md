# K-Concierge AI

한국에 머무는 외국인과 비즈니스 출장객을 위한 올인원 로컬 컨시어지 데스크입니다.
고객은 영어·일본어·중국어로 요청을 남기고, 다섯 개의 AI 비서가 역할을 나눠 처리하며,
전화·예약·결제처럼 민감한 일은 1인 운영자가 승인한 뒤에만 실행됩니다.

이 레포지토리에는 세 가지가 들어 있습니다.

1. 소개 홈페이지 (`/`, `/ko`)
2. 고객용 웹앱: 요청 접수 (`/request`, `/ko/request`), 진행 상황·결제 (`/r/<token>`). 홈 화면에 설치할 수 있습니다(PWA).
3. 요청을 분류해 에이전트별 작업 티켓을 만드는 오케스트레이션 엔진과 API
4. 운영자용 관제 대시보드 (`/admin`)

## 5-Agent 오케스트레이션

```mermaid
flowchart TD
    C[고객: 웹 폼 / Instagram·Threads DM] -->|POST /api/requests<br/>POST /api/webhooks/muse| R[오케스트레이션 라우터<br/>분류 → 견적 → 티켓 생성]
    R --> Q[(Agent Task Queue<br/>SQLite / libSQL)]

    subgraph S1[1단계: 기획·리서치]
      D1[Duet<br/>요청 분석·견적·일정표]
      G[Scout<br/>병렬 리서치]
      M[Muse<br/>DM 응대·제휴 소싱]
    end
    subgraph S2[2단계: 실행]
      P[운영자 실행<br/>한국어 전화·예약을 사람이 직접]
    end
    subgraph S3[3단계: 검수·브리핑]
      D2[Duet<br/>최종 QA·고객 브리핑]
    end
    subgraph S4[4단계: 체류 모니터링]
      T[Dots<br/>리마인드·변경 추적]
    end

    Q --> S1
    S1 -->|리서치 결과를 다음 프롬프트에 전달| H{운영자 승인<br/>Approve & Dispatch}
    H -->|승인| P
    P --> D2
    D2 -->|운영자가 검토 후 발송| N[고객 브리핑<br/>Email / WhatsApp / Instagram]
    N --> T

    S1 & P & D2 & T -.->|POST /api/webhooks/agents<br/>또는 관리자 화면에 결과 붙여넣기| Q
    A[관제 대시보드 /admin] --- Q
    A --- H
    PAY[Stripe Checkout / 모의 결제] -->|결제 완료| Q
```

| 에이전트 | 역할 | 티켓 종류 |
| --- | --- | --- |
| Duet | PM & Billing: 요청 분석, 견적·일정표, 최종 검수, 고객 브리핑 | `intake_quote`, `final_qa_briefing` |
| 운영자 실행 (티켓 코드 `PICKLE`) | Local Execution: 운영자가 직접 하는 한국어 전화 예약·예매·구매 | `phone_reservation`, `web_booking`, `purchase_proxy`, `urgent_call` |
| Muse | Social & Sourcing: Instagram/Threads DM, 제휴 숙소·쇼핑·통역 소싱 | `dm_intake`, `dm_followup`, `partner_sourcing` |
| Dots | Long-term Monitor: 체류 기간 리마인드, 예약 변경·취소 추적 | `stay_monitor`, `check_in`, `change_event` |
| Scout (티켓 코드 `GROK`) | Parallel Research: 맛집·통역·교통·가격 비교 병렬 리서치 | `parallel_research` |

### 요청과 티켓의 상태

- 요청: `PLANNED → QUOTED → PAID → IN_PROGRESS → REVIEW → DELIVERED → CLOSED` (어느 단계에서든 `CANCELLED`)
- 티켓: `QUEUED / NEEDS_APPROVAL → DISPATCHED → IN_PROGRESS → DONE` (`NEEDS_INPUT`, `FAILED`, `CANCELLED`)

실행 티켓은 운영자가 직접 처리합니다. 요청 상세에 대상, 전화번호, 한국어 통화 스크립트가 표시되고, 끝나면 결과를 한두 문장으로 기록합니다. 모든 실행 티켓은 `NEEDS_APPROVAL`로 시작합니다. 운영자가 승인하기 전에 도착한 결과는
웹훅이 409로 거절합니다. 긴급 요청을 제외하면 결제 전 승인은 별도 확인을 거쳐야 합니다.

### 에이전트는 어떻게 실행되나

이 앱은 AI 플랫폼을 직접 호출하지 않습니다. 각 에이전트는 해당 플랫폼에 `agents/` 의
시스템 프롬프트를 설정해 두고, 다음 둘 중 하나로 연결합니다.

- **수동**: `/admin` 의 요청 상세에서 **Copy prompt** 로 작업 지시문을 복사해 에이전트에 붙여넣고,
  돌아온 JSON을 "Paste the agent's reply" 에 붙여넣습니다.
- **자동**: Make·n8n·Slack 워크플로 등이 결과 JSON을 `POST /api/webhooks/agents` 로 보냅니다.

요청 분류는 규칙 기반(영·한·일·중 키워드)이며 LLM을 호출하지 않습니다.

## 로컬 실행

Node.js 20.19 이상이 필요합니다.

```bash
npm install          # 의존성 설치 + Prisma 클라이언트 생성
npm run setup        # .env 생성(비밀값 자동 생성, 관리자 비밀번호 출력) + DB 마이그레이션
npm run db:seed      # 데모 요청 5건 주입 (강남 파인다이닝 예약 + 비즈니스 통역 시나리오)
npm run dev          # http://localhost:3000
```

- 홈페이지: <http://localhost:3000> (한국어: `/ko`)
- 요청 앱: <http://localhost:3000/request> (한국어: `/ko/request`)
- 관제 대시보드: <http://localhost:3000/admin> — 비밀번호는 `npm run setup` 이 출력하며 `.env` 의 `ADMIN_PASSWORD` 에 있습니다.
- Stripe 키가 없으면 **모의 결제 모드**로 동작합니다. 고객 페이지의 결제 버튼이 테스트 결제 화면으로 이동합니다.
- 알림 채널을 설정하지 않으면 고객에게 갈 메시지는 모두 `/admin` 에 "Send by hand" 로 쌓입니다.

| 명령 | 설명 |
| --- | --- |
| `npm run check` | 타입 체크 + ESLint + 테스트 + 프로덕션 빌드 |
| `npm run typecheck` / `lint` / `test` / `build` | 각각 개별 실행 |
| `npm run db:deploy` | `prisma/migrations` 의 SQL을 `DATABASE_URL` 에 적용 (로컬 파일, Turso 모두) |
| `npm run db:migrate` | 스키마 변경 후 새 마이그레이션 생성 (개발용) |
| `npm run db:seed -- --reset` | 모든 요청을 지우고 데모 데이터를 다시 주입 |

## API

| 엔드포인트 | 인증 | 설명 |
| --- | --- | --- |
| `POST /api/requests` | 공개 (IP당 속도 제한, 허니팟) | 요청 접수 → 분류 → 견적 → 에이전트 티켓 생성 |
| `GET /api/requests` | 관리자 세션 | 요청 목록 |
| `POST /api/webhooks/agents` | `Authorization: Bearer $AGENT_WEBHOOK_SECRET` | 에이전트 작업 결과 수신. `Idempotency-Key` 헤더 지원 |
| `POST /api/webhooks/muse` | 동일 | Instagram/Threads DM 유입을 요청으로 등록 |
| `POST /api/checkout` | 고객 추적 토큰 | Stripe Checkout 또는 모의 결제 세션 생성 |
| `POST /api/webhooks/stripe` | Stripe 서명 | 결제 완료·만료·실패 반영 |
| `GET /api/health` | 공개 | DB 연결과 결제 모드 확인 |

```bash
# 요청 접수
curl -X POST http://localhost:3000/api/requests -H 'content-type: application/json' -d '{
  "customerName": "James Carter", "privacyConsent": true, "contactChannel": "EMAIL", "contactHandle": "james@example.com",
  "language": "en", "plan": "PAY_PER_TASK", "partySize": 4, "location": "Gangnam",
  "message": "Please book a fine dining restaurant in Gangnam for 4 and arrange a Korean-English interpreter."
}'

# 에이전트 결과 전송 (스키마: agents/shared/webhook-envelope.schema.json)
curl -X POST http://localhost:3000/api/webhooks/agents \
  -H "authorization: Bearer $AGENT_WEBHOOK_SECRET" -H 'content-type: application/json' \
  -d '{"taskId":"<티켓 id>","agent":"GROK","status":"DONE","summary":"...","result":{}}'
```

## 디렉토리 구조

```
agents/                  에이전트별 시스템 프롬프트(.md)와 입출력 JSON 스키마(.json)
  01-duet/ 02-pickle/ 03-muse/ 04-dots/ 05-grok/ shared/
prisma/
  schema.prisma          Request, AgentTask, RequestEvent, Payment, Notification, WebhookReceipt
  migrations/            SQL 마이그레이션
  seed.ts                데모 데이터 5건 (실제 접수·웹훅·결제·승인 함수를 그대로 호출)
scripts/
  setup.mjs              .env 생성
  migrate.ts             마이그레이션 적용 (SQLite 파일 / Turso)
src/
  app/
    page.tsx, ko/        소개 홈페이지 (영어 / 한국어)
    request/, ko/request 요청 접수 앱 (3단계 + 실시간 요약)
    r/[token]/           고객용 진행 상황·결제·브리핑 화면
    pay/mock/[ref]/      모의 결제 화면 (Stripe 키가 없을 때만 열림)
    admin/               관제 대시보드: 로그인, 보드·리스트, 요청 상세, 서버 액션
    api/                 requests, checkout, health, webhooks/{agents,muse,stripe}
    manifest.ts          PWA 매니페스트
  astryx-themes.ts       Astryx 테마 연결 (`npx astryx theme` 이 생성, 직접 수정하지 않음)
  components/
    Providers.tsx        테마, 라이트/다크 모드, 링크 컴포넌트
    ui.tsx               서버 컴포넌트에서 쓰는 Astryx 컴포넌트 재수출
    marketing/           홈페이지: 히어로 장면, 폰 데모, 에이전트 흐름, 스크롤 등장, marketing.css
    app/                 요청 앱, 앱 프레임, 결제 버튼
    admin/               프롬프트 복사, 승인 폼, 견적·브리핑 편집기
  lib/
    orchestrator/        classifier, planner, pricing, state-machine, prompts,
                         intake, results, operations, briefing, lifecycle
    domain.ts            에이전트·카테고리·상태·요금표 (클라이언트와 공유)
    site-copy.ts         홈페이지 문구 (영어 / 한국어)
    auth.ts, payments.ts, notify.ts, validation.ts, i18n.ts, db.ts, env.ts
tests/                   분류·플래너·상태 머신·요금·프롬프트 스키마 검증
```

## 기술 스택

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Astryx 디자인 시스템 0.7 (Meta, 베타) + Tailwind CSS v4 ·
Prisma 7 + libSQL(SQLite / Turso) · zod · Stripe · Vitest

## 무료 우선 흐름

고객은 결제 없이 시작합니다. 1단계(기획·리서치) 티켓은 무료로 진행되고, 운영자가 `/admin` 에서 **무료 플랜**을 다듬어 견적과 함께 보냅니다. 고객은 자기 페이지에서 플랜을 본 뒤, 전화·예약 실행을 맡기고 싶을 때만 데스크 수수료를 결제합니다. 2단계(운영자 실행) 티켓은 결제와 운영자 승인이 모두 있어야 나갑니다.

관리자 화면은 한국어이고, 고객에게 나가는 플랜·브리핑·알림 문구는 영어입니다.

## 오토파일럿

역할 이름(Duet, Scout, Muse, Dots)은 이 서비스의 자체 이름이며 네 역할 모두 Claude API로 실행합니다. 리서치 역할의 내부 코드 `GROK`, 실행 역할의 코드 `PICKLE` 은 저장된 티켓과 웹훅 호환을 위해 그대로 둡니다.

`ANTHROPIC_API_KEY` 를 설정하면 서버가 Claude API로 듀엣·스카우트(웹 검색)·뮤즈·닷 티켓을 직접 실행합니다. 요청이 들어오면 리서치 → 무료 플랜 작성 → 고객 발송까지 사람 없이 진행되고, 결제와 운영자의 전화·예약이 끝나면 최종 검수와 브리핑 발송도 자동입니다.

- 자동화하지 않는 것: 전화·예약·구매. 운영자가 **승인하고 실행 시작** 을 누른 뒤 직접 합니다.
- 실패하면 해당 티켓이 `확인 필요` 로 돌아오고, 수동(복사·붙여넣기) 흐름은 그대로 쓸 수 있습니다. 키가 없으면 전부 수동입니다.
- 설정: `AUTOPILOT`(on/off), `AUTOPILOT_AUTO_SEND`(off 면 발송은 운영자가 누름), `AUTOPILOT_MODEL`(기본 `claude-opus-5-5`), `CRON_SECRET`. `.env.example` 참고.
- 서버리스에서는 응답 후 작업이 시간 제한에 잘릴 수 있으니 `GET /api/cron/autopilot` 을 몇 분마다 호출하도록 스케줄러를 걸어 두세요.
- 코드: `src/lib/orchestrator/autopilot.ts`, `kick.ts`.

- 에이전트가 질문을 남기고 멈추면(`확인 필요`) 티켓의 **답변하고 다시 실행** 에 확인한 내용을 적습니다. 답은 다음 실행에 그대로 전달됩니다.
- 요청 상세 맨 위의 단계 안내가 지금 할 일 한 가지를 알려 줍니다 (`src/lib/operator-guide.ts`).
- 호출마다 `[autopilot] 모델 in= cached= out= searches=` 한 줄이 서버 로그에 남아 비용을 계산할 수 있습니다.

### AI 비서 (운영자 대행)

전화와 예약을 운영자 대신 실행 도구(음성 AI 등)에 맡길 때만 쓰는 선택 기능입니다. `EXECUTOR_DISPATCH_URL` 이 없으면 아무 일도 하지 않습니다. 코드: `src/lib/orchestrator/assistant.ts`.

- `ASSISTANT_APPROVE=reservations`: 결제가 끝났고, 식당 전화 예약이고, 날짜와 인원이 입력됐고, 지출 한도가 0이고, 식당 리서치에서 업체 대표번호(휴대폰 제외)를 확인했고, 고객이 요청문에 전화번호를 적지 않았고, 재시도 건이 아니고, 같은 고객의 자동 승인이 하루 2건 미만인 티켓만 대상으로 Claude가 한 번 더 검토해 승인합니다. 이 조건은 코드에 고정되어 있어 모델은 승인을 막을 수만 있고 넓힐 수는 없습니다. 병원·통역 전화, 구매 대행, 교통편 예매, 긴급 전화, 애매한 건은 사유와 함께 운영자에게 넘어옵니다. 기본값은 꺼짐입니다.
- `EXECUTOR_DISPATCH_URL`: 승인된 실행 지시를 이 주소로 POST 합니다(운영자가 승인한 건 포함). https 주소와 `EXECUTOR_DISPATCH_SECRET`(Bearer 토큰)이 있어야 보냅니다. 고객 이름이 포함되므로 개인정보 처리 위탁 대상입니다. 결과는 `POST /api/webhooks/agents` 로 받습니다.
- 타임라인에는 `AI 비서` 로 기록되고, 넘긴 건은 `OPERATOR_WEBHOOK_URL`(Slack 등)로 알림이 갑니다.
- 켜면 홈페이지의 "전화·예약은 사람이 모두 승인" 문구를 사실에 맞게 고쳐야 합니다 (`src/lib/site-copy.ts`).

### 리서치 DB

리서치 티켓이 끝날 때마다 찾은 업체(이름, 주소, 전화, 가격대, 예약 방법, 평점과 리뷰 수)가 `Place` 테이블에 쌓입니다. 고객에 대한 내용은 저장하지 않고, 통역사 같은 개인은 저장하지 않으며, 180일 동안 다시 확인되지 않은 업체는 삭제됩니다. 오토파일럿은 다음 리서치에 같은 분야의 업체를 먼저 넘겨주므로, 쌓일수록 검색이 줄고 추천이 빨라집니다. 고객이 현지인 맛집이나 조용한 곳을 찾으면 평점이 높고 리뷰 수가 적은 곳을 우선합니다. `/admin/places` 에서 볼 수 있습니다 (`src/lib/orchestrator/places.ts`).

## 디자인

- 앱 화면(요청 앱, 진행 상황, 관리자)은 [Astryx](https://astryx.atmeta.com/) 컴포넌트와 neutral 테마로 만듭니다. 컴포넌트 사용법은 `npx astryx component <이름>`, 규칙은 `AGENTS.md` 의 Astryx 블록을 보세요.
- 홈페이지는 같은 테마 토큰 위에 직접 만든 레이아웃과 모션입니다 (`src/components/marketing/`). 히어로와 폰 화면은 코드로 그린 것이며, 영상이나 3D 소재가 생기면 `HeroScene` 과 `PhoneDemo` 자리에 넣으면 됩니다.
- 모든 모션은 `prefers-reduced-motion` 을 따릅니다.

## 알아둘 점

- Astryx는 베타(0.7.31)이며 버전을 고정해 두었습니다. 올릴 때는 `npx astryx upgrade --from 0.7.31 --apply` 를 실행하세요.

- 요금표(`src/lib/domain.ts` 의 `CATEGORY_FEE_CENTS`, `PLAN_PRICE_CENTS`)와 VIP Stay Pass 조건은 임시 값입니다. 출시 전 실제 가격으로 바꾸세요.
- 제휴처 목록(`src/lib/partners.ts`)은 비어 있습니다. 실제 제휴처를 넣으면 Muse 프롬프트에 포함됩니다.
- 관리자 인증은 단일 비밀번호 + 서명 쿠키입니다. 운영자가 여러 명이 되면 교체해야 합니다.
- 속도 제한은 인스턴스 메모리에 저장됩니다. 서버리스에서 여러 인스턴스가 뜨면 인스턴스별로 따로 셉니다.

배포는 [DEPLOY.md](./DEPLOY.md), 에이전트 설정은 [agents/README.md](./agents/README.md) 를 보세요.
