import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { AGENT_META, type AgentCode } from "@/lib/domain";

/**
 * The text the operator pastes into each AI app once, as its standing
 * instructions: `agents/<dir>/system-prompt.md` followed by the output half of
 * `io-schema.json`. The AI apps cannot open files in this repository, so the
 * schema the prompt refers to by path has to travel with it.
 *
 * `agents/` is listed in `outputFileTracingIncludes` (next.config.ts) so these
 * files are present in a serverless deployment.
 */

const cache = new Map<AgentCode, string>();

/** Where the standing instructions go in each app, shown on the setup page. */
export const AGENT_SETUP_KO: Record<AgentCode, { app: string; where: string; tools: string }> = {
  DUET: {
    app: "Claude (claude.ai)",
    where: "프로젝트를 하나 만들고 '프로젝트 지침(Project instructions)'에 붙여넣습니다. 요청마다 그 프로젝트 안에서 새 채팅을 엽니다.",
    tools: "별도 도구 없이 동작합니다. 견적은 앱이 넘겨주는 요금표만 사용합니다.",
  },
  PICKLE: {
    app: "없음. 운영자가 직접 전화하고 예약합니다",
    where: "설정할 것이 없습니다. 요청 상세의 실행 안내(대상, 전화번호, 통화 스크립트)를 보고 진행한 뒤 결과를 기록합니다.",
    tools: "아래 지침은 실행을 다른 사람이나 도구에 맡길 때만 씁니다. 그 경우에도 '승인하고 실행 시작'을 누른 뒤의 지시서만 전달하세요.",
  },
  MUSE: {
    app: "Claude 등 지침을 넣을 수 있는 AI 채팅 앱",
    where: "AI 스튜디오의 맞춤 AI 지침에 붙여넣습니다. 지침 칸이 없는 화면에서는 티켓의 '지침 포함 복사'를 사용해 대화 첫 메시지로 보냅니다.",
    tools: "DM 답장은 초안만 작성합니다. 실제 발송은 운영자가 확인 후 직접 합니다.",
  },
  DOTS: {
    app: "Claude 등 지침을 넣을 수 있는 AI 채팅 앱",
    where: "맞춤형 GPT(또는 프로젝트)를 만들고 '지침(Instructions)'에 붙여넣습니다. 고객 한 명당 대화 하나를 유지하면 체류 기간 추적이 이어집니다.",
    tools: "앱에 예약 작업 기능이 있으면 켜 두어 nextCheckAt 시각에 다시 확인하도록 맡길 수 있습니다.",
  },
  GROK: {
    app: "Claude 등 웹 검색이 되는 AI 채팅 앱",
    where: "설정의 '맞춤 지침(Custom instructions)'에 붙여넣거나, 티켓의 '지침 포함 복사'로 새 대화의 첫 메시지로 보냅니다.",
    tools: "웹 검색(DeepSearch)을 켜고 실행하세요. 고객 이름과 연락처는 전달되지 않습니다.",
  },
};

export function agentSetupPrompt(agent: AgentCode): string {
  const cached = cache.get(agent);
  if (cached) return cached;

  const dir = path.join(process.cwd(), "agents", AGENT_META[agent].dir);
  const prompt = readFileSync(path.join(dir, "system-prompt.md"), "utf8").trim();
  const schema = JSON.parse(readFileSync(path.join(dir, "io-schema.json"), "utf8")) as { $defs?: { output?: unknown } };
  const output = schema.$defs?.output;

  const text = output
    ? [
        prompt,
        "",
        "---",
        "",
        `## Appendix: output JSON Schema (agents/${AGENT_META[agent].dir}/io-schema.json#/$defs/output)`,
        "",
        "Your reply must validate against this schema.",
        "",
        "```json",
        JSON.stringify(output, null, 2),
        "```",
      ].join("\n")
    : prompt;

  // In development the files are edited often; only cache a production build.
  if (process.env.NODE_ENV === "production") cache.set(agent, text);
  return text;
}

/** One message for a brand-new chat: standing instructions first, then the task. */
export function withSetup(agent: AgentCode, taskPrompt: string): string {
  return [agentSetupPrompt(agent), "", "=".repeat(60), "", taskPrompt].join("\n");
}
