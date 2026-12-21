# 에이전트 설정 가이드

각 폴더에는 두 파일이 있습니다.

- `system-prompt.md`: 해당 AI 플랫폼의 시스템 프롬프트(프로젝트 지침, Custom GPT 지침 등)에 그대로 붙여넣는 완성본
- `io-schema.json`: JSON Schema 2020-12. `$defs.input` 은 앱이 만들어 주는 작업 지시, `$defs.output` 은 에이전트가 돌려줘야 하는 결과

| 폴더 | 에이전트 | 프롬프트 언어 |
| --- | --- | --- |
| `01-duet` | Claude Duet (PM & Billing) | 영어 |
| `02-pickle` | Pickle (Local Execution) | 한국어 |
| `03-muse` | Meta Muse (Social & Sourcing) | 영어 |
| `04-dots` | ChatGPT Dots (Long-term Monitor) | 영어 |
| `05-grok` | Grok Bot (Parallel Research) | 영어 |

`shared/webhook-envelope.schema.json` 은 `POST /api/webhooks/agents` 본문의 스키마입니다.

## 설정 순서

1. 각 플랫폼에 에이전트를 만들고 `system-prompt.md` 전체를 시스템 프롬프트로 넣습니다.
2. 요청이 들어오면 `/admin` → 요청 상세 → 해당 티켓의 **Copy prompt** 로 작업 지시문을 복사해 에이전트에 보냅니다.
   지시문에는 고객 요청, 제약 조건, 앞선 에이전트의 결과가 이미 들어 있습니다.
3. 에이전트가 돌려준 JSON을 같은 티켓의 **Paste the agent's reply** 에 붙여넣거나, 자동화 도구로 웹훅에 보냅니다.

## 지켜지는 규칙

- 에이전트별로 필요한 고객 정보만 전달됩니다. Grok에는 이름과 연락처가 가지 않습니다.
- Pickle은 `params.approval.approved` 가 true일 때만 실행하도록 지시받으며, 서버도 승인 전 결과를 거절합니다.
- 웹훅 비밀값은 프롬프트에 포함되지 않습니다. 자동화 도구의 비밀 저장소에만 두세요.
- 스키마를 바꾸면 `npm test` 가 `buildAgentInput` 의 실제 출력과 대조해 어긋남을 잡아냅니다.
