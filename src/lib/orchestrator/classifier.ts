import type { Category, Urgency } from "@/lib/domain";

/**
 * Rule-based request classifier. It reads the customer's free text in English,
 * Korean, Japanese, or Chinese and decides which service categories apply.
 *
 * Deterministic on purpose: the router must behave the same with no API key
 * configured, and an operator must be able to see why a ticket was created.
 * Duet refines the reading later in its `intake_quote` task.
 *
 * Words that only describe the traveller ("business trip", "client dinner") are
 * deliberately not keywords: most customers are on business, and a bare
 * "business" used to add an interpreter ticket and its fee to a clinic booking.
 */

type Rule = { latin: string[]; cjk: string[] };

const RULES: Record<Exclude<Category, "GENERAL">, Rule> = {
  DINING: {
    latin: [
      "restaurant", "dinner", "lunch", "brunch", "breakfast", "table for", "omakase", "bbq", "barbecue",
      "michelin", "fine dining", "fine-dining", "cafe", "café", "bar", "pub", "bistro", "tasting menu",
      "hanwoo", "sushi", "izakaya", "private room",
    ],
    cjk: [
      "맛집", "식당", "레스토랑", "오마카세", "저녁 식사", "점심", "파인다이닝", "핫플", "카페",
      "한정식", "한식", "고깃집", "횟집", "밥집", "술집", "음식점", "회식", "저녁", "식사", "뷔페", "디너", "런치", "브런치",
      "レストラン", "ディナー", "ランチ", "焼肉", "居酒屋", "食事", "カフェ", "グルメ",
      "餐厅", "餐廳", "订位", "訂位", "晚餐", "午餐", "烤肉", "美食", "咖啡",
    ],
  },
  MEDICAL_BEAUTY: {
    latin: [
      "clinic", "hospital", "dermatolog", "doctor", "dentist", "dental", "skin care", "skincare", "botox",
      "filler", "laser", "hair salon", "haircut", "hairdresser", "nail", "spa", "massage", "plastic surgery",
      "checkup", "check-up", "health screening", "pharmacy", "facial", "perm", "lash", "waxing", "oriental medicine",
    ],
    cjk: [
      "병원", "피부과", "미용실", "성형", "치과", "한의원", "건강검진", "네일", "마사지", "시술", "약국",
      "クリニック", "病院", "皮膚科", "美容室", "美容院", "エステ", "歯科", "整形", "ネイル", "マッサージ",
      "医院", "皮肤科", "皮膚科", "美容", "美发", "美髮", "牙科", "整形", "按摩", "体检", "體檢",
    ],
  },
  BUSINESS: {
    latin: [
      "interpreter", "interpretation", "interpreting", "translator", "translation", "meeting", "conference",
      "business meeting", "business interpreter", "client meeting", "negotiation", "contract", "factory visit", "trade show", "expo", "exhibition",
      "investor", "supplier", "boardroom", "meeting room", "seminar",
    ],
    cjk: [
      "통역", "미팅", "회의", "비즈니스 미팅", "상담", "계약", "박람회", "전시회", "바이어",
      "通訳", "会議", "商談", "ミーティング", "展示会", "契約",
      "翻译", "翻譯", "口译", "口譯", "会议", "會議", "商务会", "商務會", "展会", "合同",
    ],
  },
  SHOPPING: {
    latin: [
      "buy", "purchase", "shopping", "order online", "deliver", "delivery", "shipping", "ship to", "olive young",
      "cosmetics", "album", "merch", "duty free", "duty-free", "gift", "souvenir", "coupang", "musinsa", "parcel",
    ],
    cjk: [
      "구매", "배송", "쇼핑", "대행", "택배", "올리브영", "선물",
      "買い物", "購入", "配送", "代行", "お土産", "ショッピング",
      "代購", "代购", "购买", "購買", "购物", "購物", "快递", "快遞", "礼物",
    ],
  },
  EMERGENCY: {
    latin: [
      "urgent", "emergency", "asap", "right now", "immediately", "lost my", "stolen", "locked out", "police",
      "stranded", "missed my flight", "missed flight", "accident", "embassy", "can't find my", "cannot find my",
    ],
    cjk: [
      "긴급", "분실", "도난", "응급", "급해", "사고",
      "緊急", "紛失", "盗難", "失くし", "なくし", "至急", "事故",
      "紧急", "緊急", "丢失", "遺失", "被盗", "被偷", "事故",
    ],
  },
};

const SIGNAL_RULES: Record<Signal, Rule> = {
  transport: {
    latin: ["ktx", "srt", "train", "taxi", "airport", "pickup", "pick-up", "transfer", "bus ticket", "chauffeur", "driver"],
    cjk: ["기차", "택시", "공항", "픽업", "電車", "タクシー", "空港", "送迎", "火车", "火車", "出租车", "機場", "机场", "接送"],
  },
  stay: {
    latin: ["hotel", "accommodation", "guesthouse", "guest house", "hanok", "airbnb", "serviced apartment", "place to stay"],
    cjk: ["숙소", "호텔", "한옥", "ホテル", "宿泊", "宿", "酒店", "住宿", "民宿"],
  },
};

export type Signal = "transport" | "stay";

export type Classification = {
  /** Every category that matched, strongest first. Never empty. */
  categories: Category[];
  primary: Category;
  urgency: Urgency;
  signals: Signal[];
  /** Matched keywords per category, kept for the operator's audit trail. */
  matched: Partial<Record<Category | Signal, string[]>>;
};

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matches(text: string, lower: string, rule: Rule): string[] {
  const hits: string[] = [];
  for (const keyword of rule.latin) {
    // Word-start match so "bar" does not fire on "barber" but "dermatolog" still covers "dermatologist".
    const suffix = keyword.length <= 4 ? "\\b" : "";
    if (new RegExp(`(^|[^a-z])${escapeRegExp(keyword)}${suffix}`, "i").test(lower)) hits.push(keyword);
  }
  for (const keyword of rule.cjk) {
    if (text.includes(keyword) && !hits.includes(keyword)) hits.push(keyword);
  }
  return hits;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function classifyRequest(input: {
  message: string;
  serviceDate?: Date | null;
  /** Category the customer picked in the form, if any. It always counts. */
  hint?: Category | null;
  now?: Date;
}): Classification {
  const text = input.message.normalize("NFKC");
  const lower = text.toLowerCase();
  const matched: Classification["matched"] = {};
  const scores = new Map<Category, number>();

  for (const [category, rule] of Object.entries(RULES) as [Exclude<Category, "GENERAL">, Rule][]) {
    const hits = matches(text, lower, rule);
    if (hits.length > 0) {
      matched[category] = hits;
      scores.set(category, hits.length);
    }
  }

  if (input.hint && input.hint !== "GENERAL") {
    // A deliberate choice in the form outweighs keyword counts.
    scores.set(input.hint, (scores.get(input.hint) ?? 0) + 100);
  }

  const categories = [...scores.entries()].sort((a, b) => b[1] - a[1]).map(([category]) => category);
  if (categories.length === 0) categories.push("GENERAL");

  const signals: Signal[] = [];
  for (const [signal, rule] of Object.entries(SIGNAL_RULES) as [Signal, Rule][]) {
    const hits = matches(text, lower, rule);
    if (hits.length > 0) {
      matched[signal] = hits;
      signals.push(signal);
    }
  }

  // The clock is read only when there is a date to compare, so a render with no date stays pure.
  const untilService = input.serviceDate ? input.serviceDate.getTime() - (input.now ?? new Date()).getTime() : null;
  const soon = untilService != null && untilService < DAY_MS && untilService > -DAY_MS;
  const urgency: Urgency = categories.includes("EMERGENCY") || soon ? "URGENT" : "NORMAL";

  return { categories, primary: categories[0], urgency, signals, matched };
}
