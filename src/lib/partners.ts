/**
 * The desk's partner directory. Muse marks a sourcing candidate as `partner: true`
 * only when it appears here, so add a provider only once an agreement is in place.
 *
 * Empty by default: no partner is implied until the operator lists one.
 */
export type Partner = { name: string; type: string; url: string | null };

export const PARTNERS: Partner[] = [];
