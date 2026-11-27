import type { Charity, DonorSite, RunStop, Surplus, SurplusCategory, SurplusStatus } from '../model';
import {
  HALO_MAX_MIN,
  HALO_MAX_R,
  HALO_MIN_R,
  KM_PENALTY,
  MAX_UNCHILLED_MIN,
  MEAL_KG,
  SAFETY_MARGIN_MIN,
  SERVICE_STOP_MIN,
  VAN_KG,
  VAN_SPEED_KMH,
} from './config';

/** Meals equivalent for a given weight in kg (Rule 2 & 5). */
export function mealsForKg(kg: number): number {
  if (!Number.isFinite(kg) || kg <= 0) return 0;
  return kg / MEAL_KG;
}

/** Euclidean distance in km between two town-grid points. */
export function distanceKm(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/** Driving time in minutes at VAN_SPEED_KMH. */
export function travelMinutes(km: number): number {
  return (km / VAN_SPEED_KMH) * 60;
}

/** Parse "HH:MM" on the local date of `ref`. */
export function parseHHMMOnDay(ref: Date, hhmm: string): Date {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr ?? 0);
  const m = Number(mStr ?? 0);
  const d = new Date(ref);
  d.setHours(h, m, 0, 0);
  return d;
}

/** Format a Date as HH:MM (24h). */
export function formatHHMM(d: Date | string): string {
  const dt = typeof d === 'string' ? new Date(d) : d;
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

/** Rule 4: a post past safeUntil is expired (computed, not stored drift). */
export function effectiveStatus(s: Surplus, now: Date): SurplusStatus {
  if (s.status === 'delivered' || s.status === 'declined' || s.status === 'expired') {
    return s.status;
  }
  if (new Date(s.safeUntil).getTime() <= now.getTime()) {
    return 'expired';
  }
  return s.status;
}

/** Whole minutes remaining until safeUntil (0 if expired). */
export function minutesLeft(s: Surplus, now: Date): number {
  const diffMs = new Date(s.safeUntil).getTime() - now.getTime();
  return Math.max(0, Math.round(diffMs / 60_000));
}

/**
 * Deterministic halo radius in SVG px from minutes left.
 * Gutted (0) when expired; otherwise scales linearly from HALO_MIN_R to HALO_MAX_R.
 */
export function haloRadiusForMinutes(mins: number): number {
  if (mins <= 0) return 0;
  const clamped = Math.min(HALO_MAX_MIN, Math.max(0, mins));
  return Number((HALO_MIN_R + (clamped / HALO_MAX_MIN) * (HALO_MAX_R - HALO_MIN_R)).toFixed(1));
}

/** Parse comma-separated categories accepted by a charity. */
export function parseAccepts(accepts: string): SurplusCategory[] {
  return accepts
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean) as SurplusCategory[];
}

/** Check whether a charity is open at `at`. */
export function isCharityOpenAt(charity: Charity, at: Date): boolean {
  const open = parseHHMMOnDay(at, charity.opensAt).getTime();
  const close = parseHHMMOnDay(at, charity.closesAt).getTime();
  const t = at.getTime();
  return t >= open && t <= close;
}

/** Remaining daily capacity (kg) for a charity given existing matched/picked/delivered posts. */
export function charityRemainingKg(
  charity: Charity,
  allSurplus: Surplus[],
  now: Date,
  excludeSurplusId?: string,
): number {
  const used = allSurplus
    .filter((s) => {
      if (s.id === excludeSurplusId) return false;
      if (s.charityId !== charity.id) return false;
      const st = effectiveStatus(s, now);
      return st === 'matched' || st === 'picked' || st === 'delivered';
    })
    .reduce((sum, s) => sum + s.kg, 0);
  return Math.max(0, Number((charity.capacityKg - used).toFixed(2)));
}

export interface FeasibilityContext {
  now: Date;
  remainingKg: number;
  /** Optional explicit transit minutes (e.g. from a multi-stop route). Defaults to direct drive + stop handling. */
  transitMinOverride?: number;
  /** Optional explicit pickup time. Defaults to max(now, readyAt). */
  pickupAtOverride?: Date;
}

export interface FeasibilityResult {
  ok: boolean;
  reasons: string[];
  distanceKm: number;
  transitMin: number;
  arrivalAt: Date;
  meals: number;
  score: number;
}

/**
 * Rule 1: Feasibility of matching a surplus post to a charity.
 * Returns all failed reasons so the Matching desk can explain every rejection.
 */
export function feasible(
  surplus: Surplus,
  site: DonorSite,
  charity: Charity,
  ctx: FeasibilityContext,
): FeasibilityResult {
  const reasons: string[] = [];
  const km = distanceKm(site.xKm, site.yKm, charity.xKm, charity.yKm);
  const directTransitMin = Math.round(travelMinutes(km) + SERVICE_STOP_MIN);
  const transitMin = ctx.transitMinOverride ?? directTransitMin;
  const readyMs = new Date(surplus.readyAt).getTime();
  const pickupAt = ctx.pickupAtOverride ?? new Date(Math.max(ctx.now.getTime(), readyMs));
  const arrivalAt = new Date(pickupAt.getTime() + transitMin * 60_000);
  const safeUntilMs = new Date(surplus.safeUntil).getTime();
  const meals = mealsForKg(surplus.kg);
  const score = Number((meals - km * KM_PENALTY).toFixed(2));

  if (effectiveStatus(surplus, ctx.now) === 'expired') {
    reasons.push('Post is past its safe-until time.');
  }

  const accepted = parseAccepts(charity.accepts);
  if (!accepted.includes(surplus.category)) {
    reasons.push(`${charity.name} does not accept ${surplus.category}.`);
  }

  if (surplus.needsChill && !charity.hasFridge) {
    reasons.push(`${charity.name} has no fridge for chilled food.`);
  }

  if (surplus.kg > ctx.remainingKg + 1e-6) {
    reasons.push(`Needs ${surplus.kg} kg but only ${ctx.remainingKg.toFixed(1)} kg capacity remains.`);
  }

  if (!isCharityOpenAt(charity, arrivalAt)) {
    reasons.push(`${charity.name} is closed at arrival (${formatHHMM(arrivalAt)}; open ${charity.opensAt}–${charity.closesAt}).`);
  }

  const latestSafeArrival = safeUntilMs - SAFETY_MARGIN_MIN * 60_000;
  if (arrivalAt.getTime() > latestSafeArrival) {
    reasons.push(`Arrival (${formatHHMM(arrivalAt)}) breaches the ${SAFETY_MARGIN_MIN}-minute safety margin before ${formatHHMM(surplus.safeUntil)}.`);
  }

  if ((surplus.category === 'prepared' || surplus.category === 'baked') && !surplus.allergensLabelled) {
    reasons.push('Prepared and baked items require allergen labels before matching.');
  }

  if (surplus.needsChill && transitMin > MAX_UNCHILLED_MIN) {
    reasons.push(`Chilled transit (${transitMin} min) exceeds the ${MAX_UNCHILLED_MIN}-minute two-hour rule.`);
  }

  return {
    ok: reasons.length === 0,
    reasons,
    distanceKm: Number(km.toFixed(2)),
    transitMin,
    arrivalAt,
    meals: Number(meals.toFixed(1)),
    score,
  };
}

export interface MatchAssignment {
  surplusId: string;
  charityId: string;
  score: number;
  distanceKm: number;
  meals: number;
}

export interface MatchOutput {
  assignments: MatchAssignment[];
  unmatched: { surplusId: string; reasons: string[] }[];
  totalScore: number;
}

/**
 * Rule 2: Earliest-deadline-first matching over open posts, each to the feasible charity
 * with best score = meals - km * KM_PENALTY, followed by a local swap improvement pass.
 */
export function matchSurplus(
  posts: Surplus[],
  sitesById: Map<string, DonorSite>,
  charities: Charity[],
  now: Date,
  existingSurplus: Surplus[] = posts,
): MatchOutput {
  const remaining = new Map<string, number>();
  for (const c of charities) {
    remaining.set(c.id, charityRemainingKg(c, existingSurplus, now));
  }

  const openPosts = posts
    .filter((p) => effectiveStatus(p, now) === 'posted')
    .sort((a, b) => new Date(a.safeUntil).getTime() - new Date(b.safeUntil).getTime());

  const assigned = new Map<string, MatchAssignment>();
  const unmatched: { surplusId: string; reasons: string[] }[] = [];

  for (const post of openPosts) {
    const site = sitesById.get(post.donorSiteId);
    if (!site) {
      unmatched.push({ surplusId: post.id, reasons: ['Donor site not found.'] });
      continue;
    }

    let best: { charity: Charity; res: FeasibilityResult } | null = null;
    const allReasons: string[] = [];

    for (const c of charities) {
      const rem = remaining.get(c.id) ?? 0;
      const res = feasible(post, site, c, { now, remainingKg: rem });
      if (res.ok) {
        if (!best || res.score > best.res.score) {
          best = { charity: c, res };
        }
      } else if (res.reasons[0]) {
        allReasons.push(`${c.name}: ${res.reasons[0]}`);
      }
    }

    if (best) {
      assigned.set(post.id, {
        surplusId: post.id,
        charityId: best.charity.id,
        score: best.res.score,
        distanceKm: best.res.distanceKm,
        meals: best.res.meals,
      });
      remaining.set(best.charity.id, Number(((remaining.get(best.charity.id) ?? 0) - post.kg).toFixed(2)));
    } else {
      unmatched.push({ surplusId: post.id, reasons: allReasons.slice(0, 3) });
    }
  }

  // Local swap improvement pass: try swapping charities between any two assigned posts if feasible and higher total score.
  const postById = new Map(openPosts.map((p) => [p.id, p]));
  const charityById = new Map(charities.map((c) => [c.id, c]));
  const ids = [...assigned.keys()];

  let improved = true;
  let guard = 0;
  while (improved && guard < 20) {
    improved = false;
    guard++;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const aId = ids[i]!;
        const bId = ids[j]!;
        const aAssign = assigned.get(aId)!;
        const bAssign = assigned.get(bId)!;
        if (aAssign.charityId === bAssign.charityId) continue;

        const pA = postById.get(aId)!;
        const pB = postById.get(bId)!;
        const sA = sitesById.get(pA.donorSiteId)!;
        const sB = sitesById.get(pB.donorSiteId)!;
        const cA = charityById.get(aAssign.charityId)!;
        const cB = charityById.get(bAssign.charityId)!;

        const remCA = (remaining.get(cA.id) ?? 0) + pA.kg;
        const remCB = (remaining.get(cB.id) ?? 0) + pB.kg;

        const resAonB = feasible(pA, sA, cB, { now, remainingKg: remCB });
        const resBonA = feasible(pB, sB, cA, { now, remainingKg: remCA });

        if (resAonB.ok && resBonA.ok && resAonB.score + resBonA.score > aAssign.score + bAssign.score + 0.01) {
          assigned.set(aId, {
            surplusId: aId,
            charityId: cB.id,
            score: resAonB.score,
            distanceKm: resAonB.distanceKm,
            meals: resAonB.meals,
          });
          assigned.set(bId, {
            surplusId: bId,
            charityId: cA.id,
            score: resBonA.score,
            distanceKm: resBonA.distanceKm,
            meals: resBonA.meals,
          });
          remaining.set(cA.id, Number((remCA - pB.kg).toFixed(2)));
          remaining.set(cB.id, Number((remCB - pA.kg).toFixed(2)));
          improved = true;
        }
      }
    }
  }

  const assignments = [...assigned.values()];
  const totalScore = Number(assignments.reduce((s, a) => s + a.score, 0).toFixed(2));
  return { assignments, unmatched, totalScore };
}

export interface RoutePair {
  surplus: Surplus;
  site: DonorSite;
  charity: Charity;
}

export interface PlannedStop {
  seq: number;
  kind: 'pickup' | 'dropoff';
  surplusId: string;
  item: string;
  placeName: string;
  xKm: number;
  yKm: number;
  eta: Date;
  kgDelta: number;
}

export interface RoutePlanResult {
  ok: boolean;
  stops: PlannedStop[];
  totalKm: number;
  failedStop?: { surplusId: string; item: string; reason: string };
}

interface StopCandidate {
  kind: 'pickup' | 'dropoff';
  pair: RoutePair;
  placeName: string;
  xKm: number;
  yKm: number;
}

function evaluateSequence(
  seq: StopCandidate[],
  depot: { xKm: number; yKm: number },
  startAt: Date,
  vanKg: number,
): { ok: boolean; stops: PlannedStop[]; totalKm: number; failReason?: string; failSurplus?: Surplus } {
  let x = depot.xKm;
  let y = depot.yKm;
  let tMs = startAt.getTime();
  let loadKg = 0;
  let totalKm = 0;
  const pickupTimeBySurplus = new Map<string, number>();
  const stops: PlannedStop[] = [];

  for (let i = 0; i < seq.length; i++) {
    const st = seq[i]!;
    const legKm = distanceKm(x, y, st.xKm, st.yKm);
    totalKm += legKm;
    tMs += travelMinutes(legKm) * 60_000;

    if (st.kind === 'pickup') {
      const readyMs = new Date(st.pair.surplus.readyAt).getTime();
      const winStart = parseHHMMOnDay(startAt, st.pair.site.pickupFrom).getTime();
      const winEnd = parseHHMMOnDay(startAt, st.pair.site.pickupTo).getTime();
      const earliest = Math.max(readyMs, winStart);
      if (tMs < earliest) tMs = earliest;

      if (tMs > winEnd) {
        return {
          ok: false,
          stops,
          totalKm,
          failReason: `Pickup at ${st.placeName} arrives at ${formatHHMM(new Date(tMs))}, after window close ${st.pair.site.pickupTo}.`,
          failSurplus: st.pair.surplus,
        };
      }

      loadKg += st.pair.surplus.kg;
      if (loadKg > vanKg + 1e-6) {
        return {
          ok: false,
          stops,
          totalKm,
          failReason: `Van capacity (${vanKg} kg) exceeded picking up ${st.pair.surplus.item} (${loadKg.toFixed(1)} kg).`,
          failSurplus: st.pair.surplus,
        };
      }

      pickupTimeBySurplus.set(st.pair.surplus.id, tMs);
      stops.push({
        seq: i + 1,
        kind: 'pickup',
        surplusId: st.pair.surplus.id,
        item: st.pair.surplus.item,
        placeName: st.placeName,
        xKm: st.xKm,
        yKm: st.yKm,
        eta: new Date(tMs),
        kgDelta: st.pair.surplus.kg,
      });
    } else {
      const pTime = pickupTimeBySurplus.get(st.pair.surplus.id);
      if (pTime === undefined) {
        return {
          ok: false,
          stops,
          totalKm,
          failReason: `Drop-off for ${st.pair.surplus.item} scheduled before pickup.`,
          failSurplus: st.pair.surplus,
        };
      }

      const openMs = parseHHMMOnDay(startAt, st.pair.charity.opensAt).getTime();
      const closeMs = parseHHMMOnDay(startAt, st.pair.charity.closesAt).getTime();
      if (tMs < openMs) tMs = openMs;

      if (tMs > closeMs) {
        return {
          ok: false,
          stops,
          totalKm,
          failReason: `Drop-off at ${st.placeName} arrives at ${formatHHMM(new Date(tMs))}, after closing at ${st.pair.charity.closesAt}.`,
          failSurplus: st.pair.surplus,
        };
      }

      const latestSafe = new Date(st.pair.surplus.safeUntil).getTime() - SAFETY_MARGIN_MIN * 60_000;
      if (tMs > latestSafe) {
        return {
          ok: false,
          stops,
          totalKm,
          failReason: `Drop-off for ${st.pair.surplus.item} at ${formatHHMM(new Date(tMs))} breaches the ${SAFETY_MARGIN_MIN}-minute safety margin.`,
          failSurplus: st.pair.surplus,
        };
      }

      const unchilledMin = Math.round((tMs - pTime) / 60_000);
      if (st.pair.surplus.needsChill && unchilledMin > MAX_UNCHILLED_MIN) {
        return {
          ok: false,
          stops,
          totalKm,
          failReason: `Chilled item ${st.pair.surplus.item} would spend ${unchilledMin} min unchilled (limit ${MAX_UNCHILLED_MIN} min).`,
          failSurplus: st.pair.surplus,
        };
      }

      loadKg = Math.max(0, loadKg - st.pair.surplus.kg);
      stops.push({
        seq: i + 1,
        kind: 'dropoff',
        surplusId: st.pair.surplus.id,
        item: st.pair.surplus.item,
        placeName: st.placeName,
        xKm: st.xKm,
        yKm: st.yKm,
        eta: new Date(tMs),
        kgDelta: -st.pair.surplus.kg,
      });
    }

    tMs += SERVICE_STOP_MIN * 60_000;
    x = st.xKm;
    y = st.yKm;
  }

  return { ok: true, stops, totalKm: Number(totalKm.toFixed(2)) };
}

/**
 * Rule 3: Cheapest insertion of each pickup and its drop-off into the van's route
 * minimising distance at 30 km/h, with precedence (pickup before drop-off), van capacity,
 * time windows, safety margin, and the 120-minute chilled rule.
 */
export function planRoute(
  pairs: RoutePair[],
  depot: { xKm: number; yKm: number },
  startAt: Date,
  vanKg: number = VAN_KG,
): RoutePlanResult {
  const ordered = [...pairs].sort(
    (a, b) => new Date(a.surplus.safeUntil).getTime() - new Date(b.surplus.safeUntil).getTime(),
  );

  let current: StopCandidate[] = [];
  let currentStops: PlannedStop[] = [];
  let currentKm = 0;

  for (const pair of ordered) {
    const pickup: StopCandidate = {
      kind: 'pickup',
      pair,
      placeName: pair.site.name,
      xKm: pair.site.xKm,
      yKm: pair.site.yKm,
    };
    const dropoff: StopCandidate = {
      kind: 'dropoff',
      pair,
      placeName: pair.charity.name,
      xKm: pair.charity.xKm,
      yKm: pair.charity.yKm,
    };

    let bestSeq: StopCandidate[] | null = null;
    let bestEval: ReturnType<typeof evaluateSequence> | null = null;
    let lastFailReason = `Could not insert ${pair.surplus.item} within time windows.`;

    for (let pIdx = 0; pIdx <= current.length; pIdx++) {
      for (let dIdx = pIdx + 1; dIdx <= current.length + 1; dIdx++) {
        const candidate = [...current];
        candidate.splice(pIdx, 0, pickup);
        candidate.splice(dIdx, 0, dropoff);

        const ev = evaluateSequence(candidate, depot, startAt, vanKg);
        if (ev.ok) {
          if (!bestEval || ev.totalKm < bestEval.totalKm) {
            bestEval = ev;
            bestSeq = candidate;
          }
        } else if (ev.failReason) {
          lastFailReason = ev.failReason;
        }
      }
    }

    if (!bestSeq || !bestEval) {
      return {
        ok: false,
        stops: currentStops,
        totalKm: currentKm,
        failedStop: {
          surplusId: pair.surplus.id,
          item: pair.surplus.item,
          reason: lastFailReason,
        },
      };
    }

    current = bestSeq;
    currentStops = bestEval.stops;
    currentKm = bestEval.totalKm;
  }

  return { ok: true, stops: currentStops, totalKm: currentKm };
}

export interface DonorReceipt {
  surplusId: string;
  item: string;
  category: SurplusCategory;
  donorSiteName: string;
  charityName: string;
  kg: number;
  meals: number;
  needsChill: boolean;
  outOfTempMin: number;
  deliveredAt: string;
}

/** Rule 5: Receipts for delivered posts with kg, meals, and time out of temperature. */
export function buildDonorReceipts(
  surplus: Surplus[],
  stops: RunStop[],
  charitiesById: Map<string, Charity>,
  sitesById: Map<string, DonorSite>,
): DonorReceipt[] {
  return surplus
    .filter((s) => s.status === 'delivered')
    .map((s) => {
      const pStop = stops.find((st) => st.surplusId === s.id && st.kind === 'pickup');
      const dStop = stops.find((st) => st.surplusId === s.id && st.kind === 'dropoff');
      const pickupTime = pStop ? new Date(pStop.doneAt ?? pStop.eta).getTime() : new Date(s.readyAt).getTime();
      const dropTime = dStop ? new Date(dStop.doneAt ?? dStop.eta).getTime() : pickupTime + 24 * 60_000;
      const outOfTempMin = Math.max(1, Math.round((dropTime - pickupTime) / 60_000));
      return {
        surplusId: s.id,
        item: s.item,
        category: s.category,
        donorSiteName: sitesById.get(s.donorSiteId)?.name ?? 'Donor site',
        charityName: (s.charityId ? charitiesById.get(s.charityId)?.name : null) ?? 'Partner charity',
        kg: s.kg,
        meals: Number(mealsForKg(s.kg).toFixed(1)),
        needsChill: s.needsChill,
        outOfTempMin,
        deliveredAt: dStop?.doneAt ?? dStop?.eta ?? s.safeUntil,
      };
    })
    .sort((a, b) => new Date(b.deliveredAt).getTime() - new Date(a.deliveredAt).getTime());
}
