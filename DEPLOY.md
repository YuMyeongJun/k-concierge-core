# 배포 가이드

두 가지 경로를 지원합니다. 어느 쪽이든 아래 환경변수가 필요합니다.

| 변수 | 필수 | 설명 |
| --- | --- | --- |
| `DATABASE_URL` | 예 | `file:...` (SQLite 파일) 또는 `libsql://...` (Turso) |
| `DATABASE_AUTH_TOKEN` | Turso일 때 | Turso 데이터베이스 토큰 |
| `APP_URL` | 예 | 공개 주소. 고객 추적 링크와 결제 리디렉션에 쓰입니다 |
| `ADMIN_PASSWORD` | 예 | `/admin` 로그인 비밀번호. 길고 무작위로 |
| `AUTH_SECRET` | 권장 | 세션 쿠키 서명 키 (`openssl rand -base64 32`) |
| `AGENT_WEBHOOK_SECRET` | 예 | 에이전트·DM 웹훅 인증 |
| `ANTHROPIC_API_KEY` | 오토파일럿 사용 시 | 비우면 모든 티켓을 수동으로 처리. `AUTOPILOT_AUTO_SEND=off` 로 고객 발송만 수동으로 둘 수 있음 |
| `CRON_SECRET` | 오토파일럿 사용 시 권장 | `GET /api/cron/autopilot` 보호. 스케줄러가 몇 분마다 호출해 중단된 작업을 이어감 |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | 실결제 시 | 둘 다 비우면 모의 결제 모드 |
| `RESEND_API_KEY`, `NOTIFY_FROM_EMAIL` | 선택 | 이메일 자동 발송 |
| `NOTIFY_WEBHOOK_URL` | 선택 | WhatsApp/Instagram 발송 릴레이 (Make, n8n 등) |
| `OPERATOR_WEBHOOK_URL` | 선택 | 운영자 알림 (Slack incoming webhook 등) |

> 모의 결제 모드에서는 누구나 테스트 결제 화면에서 "결제 완료"를 누를 수 있습니다.
> 실제 고객을 받기 전에 반드시 Stripe 키를 설정하세요.

## A. Vercel + Turso

Vercel의 파일 시스템은 영구적이지 않으므로 SQLite 파일 대신 Turso(libSQL)를 씁니다.

1. Turso에서 데이터베이스를 만들고 URL과 토큰을 받습니다.
   ```bash
   turso db create k-concierge
   turso db show k-concierge --url
   turso db tokens create k-concierge
   ```
2. 마이그레이션을 적용합니다. 스키마가 바뀔 때마다 다시 실행합니다.
   ```bash
   DATABASE_URL="libsql://..." DATABASE_AUTH_TOKEN="..." npm run db:deploy
   ```
3. Vercel에 레포지토리를 연결하고 위 표의 환경변수를 등록합니다. 빌드 명령은 기본값(`npm run build`)을 그대로 씁니다.
4. 배포 후 `https://<도메인>/api/health` 가 `{"ok":true,"database":"up"}` 을 돌려주는지 확인합니다.
5. Stripe 대시보드에서 웹훅 엔드포인트 `https://<도메인>/api/webhooks/stripe` 를 등록하고
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed`, `checkout.session.expired` 이벤트를 선택한 뒤,
   서명 비밀값을 `STRIPE_WEBHOOK_SECRET` 에 넣습니다.

## B. Docker (단일 서버)

SQLite 파일을 볼륨에 보관합니다. 컨테이너는 시작할 때 마이그레이션을 적용합니다.

```bash
cp .env.example .env      # 값 채우기 (APP_URL, ADMIN_PASSWORD, AGENT_WEBHOOK_SECRET ...)
docker compose up -d --build
curl http://localhost:3000/api/health
```

- 데이터는 `kc-data` 볼륨의 `/data/kconcierge.db` 에 있습니다. 이 파일을 정기적으로 백업하세요.
- 앞단에 HTTPS 리버스 프록시(Caddy, nginx 등)를 두세요. 관리자 쿠키는 프로덕션에서 HTTPS로만 전송됩니다.
- 데모 데이터가 필요하면: `docker compose exec app npm run db:seed`

## 배포 후 점검

1. `/` 에서 요청을 하나 접수하고, 받은 추적 링크가 열리는지 확인
2. `/admin` 로그인 → 요청이 New 칸에 있는지, 운영자 실행 티켓이 승인 대기인지 확인
3. 결제(실결제 또는 모의) 후 요청이 Paid 로 바뀌는지 확인
4. 에이전트 웹훅에 테스트 결과를 보내 200이 오는지, 비밀값 없이 보내면 401인지 확인

## 로컬에서 검증하지 못한 경로

Stripe 실결제와 Stripe 웹훅, Turso 원격 DB, Resend 이메일 발송, 알림 릴레이 웹훅은
자격 증명이 없어 이 레포지토리에서 실제로 실행해 보지 않았습니다. 첫 배포 때 위 점검 순서로 확인하세요.
