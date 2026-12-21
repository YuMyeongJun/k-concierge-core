import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/domain";

/**
 * Research memory. Each finished research ticket adds its findings to the Place
 * table; the next research ticket on the same track is handed what is already
 * known, so it verifies and extends instead of searching from nothing.
 */

const text = z.string().trim().min(1).max(600).nullish().catch(null);
const int = z.number().int().min(0).max(2_000_000_000).nullish().catch(null);

const findingSchema = z.object({
  name: z.string().trim().min(1).max(200),
  nameEn: text,
  category: text,
  address: text,
  phone: text,
  url: text,
  priceMinKrw: int,
  priceMaxKrw: int,
  priceBasis: text,
  bookingChannel: text,
  foreignerNotes: text,
  confidence: z.enum(["HIGH", "MEDIUM", "LOW"]).catch("MEDIUM"),
  rating: z.number().min(0).max(10).nullish().catch(null),
  reviewCount: int,
  ratingSource: text,
});

const resultSchema = z.object({
  tracks: z.array(z.object({ id: z.string().trim().min(1).max(60), findings: z.array(z.unknown()).catch([]) })).catch([]),
});

function placeKey(track: string, name: string, phone: string | null | undefined): string {
  const digits = phone?.replace(/\D/g, "") ?? "";
  const base = name.toLowerCase().normalize("NFKC").replace(/[\s·.,'"()\-_/]+/g, "");
  return `${track}:${base}${digits.length >= 7 ? `:${digits.slice(-8)}` : ""}`.slice(0, 190);
}

/**
 * What is deliberately not kept: `why` (written for one customer, so it can
 * describe that customer's situation) and the business track (individual
 * interpreters are people, not venues). Rows not seen for 180 days are deleted.
 */
const NOT_STORED_TRACKS = ["business"];
const KEEP_DAYS = 180;

export async function forgetStalePlaces(): Promise<number> {
  try {
    const removed = await db.place.deleteMany({ where: { lastSeenAt: { lt: new Date(Date.now() - KEEP_DAYS * 86_400_000) } } });
    return removed.count;
  } catch (error) {
    console.error("[places] could not remove stale rows", error);
    return 0;
  }
}

/** Stores what a finished research ticket found. Never throws: memory must not fail a result. */
export async function rememberPlaces(taskId: string): Promise<number> {
  try {
    const task = await db.agentTask.findUnique({ where: { id: taskId }, include: { request: { select: { code: true } } } });
    if (!task || task.type !== "parallel_research" || task.status !== "DONE") return 0;
    const result = resultSchema.safeParse(parseJson<unknown>(task.result, null));
    if (!result.success) return 0;

    let stored = 0;
    for (const track of result.data.tracks) {
      if (NOT_STORED_TRACKS.includes(track.id)) continue;
      for (const raw of track.findings.slice(0, 12)) {
        const finding = findingSchema.safeParse(raw);
        if (!finding.success) continue;
        const { name, phone, ...rest } = finding.data;
        const key = placeKey(track.id, name, phone);
        // A later sighting refreshes a field only when it actually has a value for it.
        const known = Object.fromEntries(Object.entries({ phone, ...rest }).filter(([, value]) => value != null));
        await db.place.upsert({
          where: { key },
          create: { key, track: track.id, name, ...known, lastRequestCode: task.request.code },
          update: { ...known, timesFound: { increment: 1 }, lastSeenAt: new Date(), lastRequestCode: task.request.code },
        });
        stored += 1;
      }
    }
    return stored;
  } catch (error) {
    console.error(`[places] could not store findings of ${taskId}`, error);
    return 0;
  }
}

const QUIET = /hidden|local|non[- ]?tourist|off the beaten|less[- ]known|lesser[- ]known|not touristy|quiet|hole[- ]in[- ]the[- ]wall|로컬|현지인|숨은|조용|한적|穴場|地元|隠れ|小众|本地人|人少/i;

/** Whether the customer is asking for places most visitors have not found. */
export function wantsQuietPlaces(message: string): boolean {
  return QUIET.test(message);
}

/**
 * A prompt section listing what earlier research already knows for these tracks.
 * Empty when nothing is known. Places near the requested area come first, and
 * for a customer who wants quiet places, well-rated ones with few reviews do.
 */
export async function knownPlacesBrief(input: { tracks: string[]; location: string | null; message: string }): Promise<string> {
  if (input.tracks.length === 0) return "";
  const rows = await db.place.findMany({ where: { track: { in: input.tracks } }, orderBy: { lastSeenAt: "desc" }, take: 80 });
  if (rows.length === 0) return "";

  const quiet = wantsQuietPlaces(input.message);
  const areaWords = `${input.location ?? ""} ${input.message}`.toLowerCase().match(/[a-z가-힣一-龥ぁ-んァ-ヶ]{2,}/g) ?? [];
  const score = (row: (typeof rows)[number]) => {
    const where = `${row.address ?? ""} ${row.name} ${row.nameEn ?? ""}`.toLowerCase();
    let points = areaWords.some((word) => word.length >= 3 && where.includes(word)) ? 3 : 0;
    if (row.confidence === "HIGH") points += 1;
    if (quiet && row.rating != null && row.rating >= 4.2 && row.reviewCount != null && row.reviewCount < 300) points += 3;
    return points;
  };
  const picked = rows.sort((a, b) => score(b) - score(a)).slice(0, 12);
  const now = Date.now();

  const lines = picked.map((row) => {
    const days = Math.round((now - row.lastSeenAt.getTime()) / 86_400_000);
    const price = row.priceMinKrw != null || row.priceMaxKrw != null ? `KRW ${row.priceMinKrw ?? "?"}-${row.priceMaxKrw ?? "?"}${row.priceBasis ? ` ${row.priceBasis}` : ""}` : null;
    const reviews = row.rating != null || row.reviewCount != null ? `rating ${row.rating ?? "?"}, ${row.reviewCount ?? "?"} reviews${row.ratingSource ? ` (${row.ratingSource})` : ""}` : null;
    return `- [${row.track}] ${[row.name, row.nameEn, row.category, row.address, row.phone, row.url, price, row.bookingChannel, reviews, row.foreignerNotes, `checked ${days} days ago`, `confidence ${row.confidence}`].filter(Boolean).join(" | ")}`;
  });

  return [
    "## Places the desk already knows",
    "",
    "Earlier research for other customers found these. Start from them: reuse the ones that fit this request, and search only for what is missing or stale.",
    "Re-check opening status, price and booking channel for anything checked more than 30 days ago before you rely on it. Drop any that do not fit; do not include a place just because it is listed here.",
    ...(quiet ? ["This customer asked for places most visitors have not found. Prefer well-rated places with few reviews, and say what the rating and review count are."] : []),
    "",
    ...lines,
  ].join("\n");
}

export type PlanVenue = {
  name: string;
  nameEn: string | null;
  address: string | null;
  price: string | null;
  booking: string | null;
  /** The venue's own site or booking page, when the research found one. */
  url: string | null;
  /** Map searches by name: where the customer sees photos, the menu and reviews for themselves. */
  naverMap: string;
  googleMap: string;
};

/**
 * The venues behind a plan, with links the customer can open to judge them:
 * photos, menus and reviews live on the map services, so the desk links there
 * instead of copying them.
 */
export function planVenues(tasks: { type: string; status: string; result: string | null }[]): PlanVenue[] {
  const venues: PlanVenue[] = [];
  const seen = new Set<string>();
  for (const task of tasks) {
    if (task.type !== "parallel_research" || task.status !== "DONE") continue;
    const result = resultSchema.safeParse(parseJson<unknown>(task.result, null));
    if (!result.success) continue;
    for (const track of result.data.tracks) {
      if (NOT_STORED_TRACKS.includes(track.id)) continue;
      for (const raw of track.findings.slice(0, 8)) {
        const finding = findingSchema.safeParse(raw);
        if (!finding.success || seen.has(finding.data.name)) continue;
        seen.add(finding.data.name);
        const { name, nameEn, address, url, priceMinKrw, priceMaxKrw, priceBasis, bookingChannel } = finding.data;
        const won = (value: number) => `${value.toLocaleString("en-US")} KRW`;
        const price =
          priceMinKrw != null && priceMaxKrw != null && priceMaxKrw > priceMinKrw
            ? `${won(priceMinKrw)} – ${won(priceMaxKrw)}`
            : priceMinKrw != null || priceMaxKrw != null
              ? won((priceMinKrw ?? priceMaxKrw) as number)
              : null;
        const query = encodeURIComponent(name);
        venues.push({
          name,
          nameEn: nameEn ?? null,
          address: address ?? null,
          price: price ? `${price}${priceBasis ? ` (${priceBasis})` : ""}` : null,
          booking: bookingChannel ?? null,
          url: url && /^https:\/\/[^\s]+$/.test(url) ? url : null,
          naverMap: `https://map.naver.com/p/search/${query}`,
          googleMap: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${address ?? "Seoul"}`)}`,
        });
        if (venues.length >= 5) return venues;
      }
    }
  }
  return venues;
}
