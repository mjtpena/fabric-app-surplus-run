import { describe, expect, it } from 'vitest';

import type { Charity, DonorSite, Surplus } from '../model';
import { MAX_UNCHILLED_MIN, MEAL_KG, SAFETY_MARGIN_MIN } from './config';
import {
  charityRemainingKg,
  effectiveStatus,
  feasible,
  haloRadiusForMinutes,
  matchSurplus,
  mealsForKg,
  minutesLeft,
  planRoute,
} from './rules';

const NOW = new Date('2026-12-18T14:00:00');

function mkSite(over: Partial<DonorSite> = {}): DonorSite {
  return {
    id: 'site-1',
    name: 'Guildhall Kitchen',
    ownerSub: 'demo-donor',
    xKm: 2,
    yKm: 3,
    pickupFrom: '13:00',
    pickupTo: '19:00',
    ...over,
  };
}

function mkCharity(over: Partial<Charity> = {}): Charity {
  return {
    id: 'ch-1',
    name: 'St Jude Pantry',
    xKm: 5,
    yKm: 3,
    accepts: 'baked,produce,dairy,prepared,packaged',
    hasFridge: true,
    hasFreezer: true,
    capacityKg: 80,
    opensAt: '09:00',
    closesAt: '20:00',
    ...over,
  };
}

function mkSurplus(over: Partial<Surplus> = {}): Surplus {
  return {
    id: 'sur-1',
    donorSiteId: 'site-1',
    ownerSub: 'demo-donor',
    item: 'Roast root trays',
    category: 'prepared',
    kg: 10.8,
    readyAt: new Date(NOW.getTime() - 15 * 60_000).toISOString(),
    safeUntil: new Date(NOW.getTime() + 180 * 60_000).toISOString(),
    needsChill: true,
    allergensLabelled: true,
    allergens: 'celery',
    charityId: null,
    status: 'posted',
    ...over,
  };
}

describe('Surplus Run domain rules', () => {
  it('AC1: blocks prepared or baked items without allergen labels and explains why', () => {
    const post = mkSurplus({ category: 'prepared', allergensLabelled: false });
    const res = feasible(post, mkSite(), mkCharity(), { now: NOW, remainingKg: 50 });
    expect(res.ok).toBe(false);
    expect(res.reasons.some((r) => /allergen/i.test(r))).toBe(true);

    const baked = mkSurplus({ category: 'baked', allergensLabelled: false });
    const resBaked = feasible(baked, mkSite(), mkCharity(), { now: NOW, remainingKg: 50 });
    expect(resBaked.ok).toBe(false);
  });

  it('AC3: rejects chilled item when transit exceeds 120 minutes', () => {
    const post = mkSurplus({ needsChill: true });
    const res = feasible(post, mkSite(), mkCharity(), {
      now: NOW,
      remainingKg: 50,
      transitMinOverride: MAX_UNCHILLED_MIN + 5,
    });
    expect(res.ok).toBe(false);
    expect(res.reasons.some((r) => /two-hour|120/i.test(r))).toBe(true);
  });

  it('checks fridge, category, capacity, open hours, and 60-minute safety margin', () => {
    const noFridge = feasible(mkSurplus({ needsChill: true }), mkSite(), mkCharity({ hasFridge: false }), {
      now: NOW,
      remainingKg: 50,
    });
    expect(noFridge.ok).toBe(false);
    expect(noFridge.reasons.some((r) => /fridge/i.test(r))).toBe(true);

    const closed = feasible(mkSurplus(), mkSite(), mkCharity({ closesAt: '14:05' }), {
      now: NOW,
      remainingKg: 50,
    });
    expect(closed.ok).toBe(false);
    expect(closed.reasons.some((r) => /closed/i.test(r))).toBe(true);

    const tight = feasible(
      mkSurplus({ safeUntil: new Date(NOW.getTime() + (SAFETY_MARGIN_MIN - 5) * 60_000).toISOString() }),
      mkSite(),
      mkCharity(),
      { now: NOW, remainingKg: 50 },
    );
    expect(tight.ok).toBe(false);
    expect(tight.reasons.some((r) => /safety margin/i.test(r))).toBe(true);
  });

  it('AC5: computes meals as kg / MEAL_KG everywhere', () => {
    expect(mealsForKg(10.8)).toBeCloseTo(10.8 / MEAL_KG, 5);
    expect(mealsForKg(5.4)).toBeCloseTo(10, 5);
    expect(mealsForKg(0)).toBe(0);
  });

  it('Rule 2: matches earliest deadline first and improves via local swap', () => {
    const sA = mkSite({ id: 'sA', xKm: 0, yKm: 0 });
    const sB = mkSite({ id: 'sB', xKm: 10, yKm: 0 });
    const cWest = mkCharity({ id: 'cW', name: 'West', xKm: 1, yKm: 0, capacityKg: 12 });
    const cEast = mkCharity({ id: 'cE', name: 'East', xKm: 9, yKm: 0, capacityKg: 12 });

    const p1 = mkSurplus({ id: 'p1', donorSiteId: 'sA', kg: 10, safeUntil: new Date(NOW.getTime() + 140 * 60_000).toISOString() });
    const p2 = mkSurplus({ id: 'p2', donorSiteId: 'sB', kg: 10, safeUntil: new Date(NOW.getTime() + 180 * 60_000).toISOString() });

    const out = matchSurplus([p1, p2], new Map([['sA', sA], ['sB', sB]]), [cWest, cEast], NOW, []);
    expect(out.assignments).toHaveLength(2);
    expect(out.assignments.find((a) => a.surplusId === 'p1')?.charityId).toBe('cW');
    expect(out.assignments.find((a) => a.surplusId === 'p2')?.charityId).toBe('cE');
  });

  it('AC2: route puts every pickup before its drop-off, respects windows, and names infeasible stop', () => {
    const s1 = mkSite({ id: 's1', xKm: 2, yKm: 2 });
    const s2 = mkSite({ id: 's2', xKm: 6, yKm: 2 });
    const c1 = mkCharity({ id: 'c1', xKm: 4, yKm: 4 });
    const c2 = mkCharity({ id: 'c2', xKm: 8, yKm: 4 });
    const p1 = mkSurplus({ id: 'p1', donorSiteId: 's1', item: 'Sourdough loaves', kg: 15 });
    const p2 = mkSurplus({ id: 'p2', donorSiteId: 's2', item: 'Winter squash crates', kg: 20 });

    const plan = planRoute(
      [
        { surplus: p1, site: s1, charity: c1 },
        { surplus: p2, site: s2, charity: c2 },
      ],
      { xKm: 0, yKm: 0 },
      NOW,
    );
    expect(plan.ok).toBe(true);
    expect(plan.stops).toHaveLength(4);
    for (const id of ['p1', 'p2']) {
      const pi = plan.stops.findIndex((s) => s.surplusId === id && s.kind === 'pickup');
      const di = plan.stops.findIndex((s) => s.surplusId === id && s.kind === 'dropoff');
      expect(pi).toBeGreaterThanOrEqual(0);
      expect(di).toBeGreaterThan(pi);
    }

    // Infeasible case: charity closes before van can reach it
    const impossible = planRoute(
      [{ surplus: p1, site: s1, charity: mkCharity({ id: 'cClosed', name: 'Early Hall', closesAt: '13:30' }) }],
      { xKm: 0, yKm: 0 },
      NOW,
    );
    expect(impossible.ok).toBe(false);
    expect(impossible.failedStop?.item).toBe('Sourdough loaves');
    expect(impossible.failedStop?.reason).toMatch(/closing|13:30/i);
  });

  it('Rule 4 & AC4: computes expired status from clock and scales halo monotonically with minutes left', () => {
    const past = mkSurplus({ safeUntil: new Date(NOW.getTime() - 10 * 60_000).toISOString(), status: 'posted' });
    expect(effectiveStatus(past, NOW)).toBe('expired');
    expect(minutesLeft(past, NOW)).toBe(0);
    expect(haloRadiusForMinutes(0)).toBe(0);

    const soon = mkSurplus({ safeUntil: new Date(NOW.getTime() + 45 * 60_000).toISOString() });
    const later = mkSurplus({ safeUntil: new Date(NOW.getTime() + 240 * 60_000).toISOString() });
    expect(haloRadiusForMinutes(minutesLeft(later, NOW))).toBeGreaterThan(haloRadiusForMinutes(minutesLeft(soon, NOW)));
    expect(charityRemainingKg(mkCharity({ capacityKg: 40 }), [mkSurplus({ charityId: 'ch-1', kg: 12, status: 'matched' })], NOW)).toBe(28);
  });
});
