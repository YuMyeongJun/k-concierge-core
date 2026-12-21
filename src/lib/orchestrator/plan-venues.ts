import { z } from "zod";
import { parseJson } from "@/lib/domain";

/**
 * The venues behind a plan, in the shape the customer's page shows them.
 * Kept free of database imports so it can be tested on its own.
 */

const text = z.string().trim().min(1).max(600).nullish().catch(null);
const int = z.number().int().min(0).max(2_000_000_000).nullish().catch(null);
const findingSchema = z.object({ name: z.string().trim().min(1).max(200), nameEn: text, address: text, url: text, priceMinKrw: int, priceMaxKrw: int, bookingChannel: text });
const resultSchema = z.object({
  tracks: z.array(z.object({ id: z.string().trim().min(1).max(60), findings: z.array(z.unknown()).catch([]) })).catch([]),
});
/** Business-contact research is about people, not places to show a customer. */
const NOT_STORED_TRACKS = ["business"];

/** Reduces the researcher's booking note to the channels it names. */
function bookingLabel(note: string | null | undefined): string | null {
  if (!note) return null;
  const found = [
    [/catch\s?table|캐치테이블/i, "CatchTable"],
    [/naver|네이버/i, "Naver Reservation"],
    [/tabling|테이블링/i, "Tabling"],
    // "needs a Korean phone number" is a condition, not a way to book.
    [/^\s*phone\b|by phone|phone (only|booking|reservation)|전화/i, "Phone"],
  ]
    .filter(([pattern]) => (pattern as RegExp).test(note))
    .map(([, label]) => label as string);
  return found.length > 0 ? found.join(", ") : null;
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
        const { name, nameEn, address, url, priceMinKrw, priceMaxKrw, bookingChannel } = finding.data;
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
          // Research fields carry the researcher's working notes in brackets; the customer gets the fact only.
          address: address ? address.replace(/\s*\([^)]*\)\s*/g, " ").trim() || null : null,
          price,
          booking: bookingLabel(bookingChannel),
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
