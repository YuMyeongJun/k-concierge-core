# K-Concierge AI 진행 상황

마지막 검증: 2026-12-21 — `tsc` 0 오류, ESLint 0 오류·0 경고, Vitest 23/23 통과, `next build` 성공.

## Phase 1: 프로젝트 초기화 및 문서화
- [x] 디렉토리 아키텍처 설계 (Next.js 16 App Router, TypeScript, Prisma 7 + libSQL)
- [x] `README.md`: 비전, Mermaid 아키텍처 다이어그램, 로컬 실행 방법, API, 디렉토리 구조
- [x] `agents/01-duet` ~ `05-grok`: 시스템 프롬프트(`.md`)와 입출력 JSON 스키마(`.json`)
- [x] `agents/shared/webhook-envelope.schema.json`, `agents/README.md`

## Phase 2: 다국어 홈페이지 & 고객 요청 포털
- [x] Hero, 서비스 카테고리 5종, 5-Agent 작동 원리, 가격표(Pay-per-Task / VIP Stay Pass)
- [x] Interactive Request Builder (영·일·중 입력, 날짜·인원·예산·연락 채널, 실시간 접수 미리보기)
- [x] 다크/라이트 모드, 모바일 반응형, 영어 기본 + 한국어(`/ko`)
- [x] 고객용 진행 상황 페이지 `/r/[token]` (상태, 견적, 결제, 브리핑)

## Phase 3: 백엔드 API, DB, 오케스트레이션 엔진
- [x] Prisma 스키마와 마이그레이션 (Request, AgentTask, RequestEvent, Payment, Notification, WebhookReceipt)
- [x] `POST /api/requests`: 자동 분류 → 견적 → 에이전트 티켓 생성
- [x] `POST /api/webhooks/agents`: 결과 반영, 상태 전이, 고객 알림 (멱등 처리, 승인 전 결과 거절)
- [x] `POST /api/webhooks/muse`: Instagram/Threads DM 유입
- [x] Stripe Checkout 라우트 + Stripe 웹훅 + 모의 결제 모드
- [x] 알림 발송함 (Resend / 릴레이 웹훅 / 수동 발송)

## Phase 4: 운영자 관제 대시보드
- [x] `/admin` 로그인 (단일 비밀번호, 서명 쿠키, 시도 횟수 제한)
- [x] 칸반 보드 / 리스트 뷰, 승인 대기열, 에이전트별 작업량
- [x] 요청별 5개 에이전트 맞춤 프롬프트 원클릭 복사
- [x] 민감 작업 Approve & Dispatch (실행 대상·지출 한도 지정, 미결제 시 별도 확인)
- [x] 견적 편집·발송, 브리핑 자동 생성·편집·발송, 메시지 발송 상태 관리, 타임라인, 메모

## Phase 5: 통합 검증, 시드, 배포 패키지
- [x] 시드 5건 (강남 파인다이닝 전화 예약 + 비즈니스 통역, 단계별로 New / Quoted / Paid / In progress / Delivered)
- [x] TypeScript, ESLint, 테스트, 프로덕션 빌드 통과
- [x] `.env.example`, `DEPLOY.md` (Vercel + Turso, Docker), `Dockerfile`, `docker-compose.yml`

## 디자인 개편 (2026-12-21)
- [x] Astryx 디자인 시스템 도입 (neutral 테마, 라이트/다크)
- [x] 홈페이지 재디자인: 움직이는 히어로, 자동 재생 폰 데모, 에이전트 흐름 애니메이션, 스크롤 등장
- [x] 요청 접수를 `/request` 앱 화면으로 분리 (3단계, 실시간 요약), PWA 매니페스트
- [x] 진행 상황·모의 결제·관리자 화면을 Astryx 컴포넌트로 이전
- [x] 개편 후 `npm run check` 재통과, 브라우저에서 접수·승인 흐름 재검증

## 무료 플랜과 관리자 한국어화 (2026-12-21)
- [x] 무료 우선 흐름: 접수 → 무료 리서치 → 무료 플랜 발송 → (원하면) 결제 → 실행
- [x] `Request.planDraft`, `planSentAt` 추가 (마이그레이션 `20261221090000_free_plan`)
- [x] 관리자: 무료 플랜 편집기(리서치 결과로 초안, 저장, 견적과 함께 발송). 플랜 없이는 견적 발송 불가
- [x] 고객 페이지: 무료 플랜 표시, 결제는 선택 사항으로 안내
- [x] 홈페이지 요금 섹션을 무료 플랜 / 건당 결제 / VIP Stay Pass 로 재구성
- [x] 관리자 화면 전체 한국어화 (버튼, 상태, 오류 메시지, 타임라인 기록)

## 오토파일럿 (2026-12-21)
- [x] Claude API로 듀엣·스카우트·뮤즈·닷 티켓 자동 실행, 무료 플랜 자동 작성·발송, 최종 브리핑 자동 발송
- [x] 접수·결제·웹훅·관리자 조작 시 자동 시작, `GET /api/cron/autopilot` 재시도, 관리자 **지금 실행** 버튼
- [x] 실패 시 티켓을 운영자에게 반환, 키가 없으면 기존 수동 흐름 유지
- [x] 모의 Claude 서버로 전체 흐름 확인
- [x] 리서치 DB: 리서치 결과의 업체를 저장·병합하고 다음 리서치에 재사용, 평점·리뷰 수 기록, `/admin/places`
- [x] AI 비서: 조건을 통과한 전화 예약 승인 대행(기본 꺼짐), 승인된 지시의 실행 도구 전달(선택), 그 외는 사유와 함께 운영자에게 반환
- [x] 검수 반영: 웹 검색 턴에서 고객 이름·연락처 제외, 리서치 DB에 고객 관련 문장·개인 미저장과 180일 보존, QA 이슈가 있으면 브리핑 자동 발송 안 함
- [x] 실행 단계를 Pickle 앱에서 운영자 직접 실행으로 변경: 실행 안내(대상·전화·통화 스크립트)와 결과 기록 폼, 홈페이지·개인정보 문구 반영
- [x] 실제 Claude API로 전 구간 확인 (2026-12-21): 리서치(웹 검색 8회)·견적·무료 플랜·최종 검수·브리핑·리마인더 일정. 1건 약 $0.5 추정
- [x] 확인 필요 티켓에 답변하고 다시 실행, 요청 상세 상단의 단계 안내(지금 할 일), API 사용량 로그

## 실행해 보지 못한 것
- 디자인 개편 후 Docker 이미지 재빌드
- Stripe 실결제와 Stripe 웹훅, Turso 원격 DB, Resend 발송, 알림 릴레이: 자격 증명이 없어 미검증
- 요금과 VIP Stay Pass 조건은 임시 값
