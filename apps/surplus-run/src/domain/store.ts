import { PermissionError, RuleError, type DataStore } from '@x10/shared/data';
import type { Person } from '@x10/shared/identity';

import type { Charity, DonorSite, Run, RunStop, Schema, Surplus, SurplusCategory } from '../model';
import { DEPOT } from './config';
import { charityRemainingKg, feasible, planRoute } from './rules';

export interface Snapshot {
  charities: Charity[];
  sites: DonorSite[];
  surplus: Surplus[];
  runs: Run[];
  stops: RunStop[];
}

export async function loadSnapshot(store: DataStore<Schema>): Promise<Snapshot> {
  const [charities, sites, surplus, runs, stops] = await Promise.all([
    store.repo('Charity').list(),
    store.repo('DonorSite').list(),
    store.repo('Surplus').list(),
    store.repo('Run').list(),
    store.repo('RunStop').list(),
  ]);
  return { charities, sites, surplus, runs, stops };
}

export interface PostSurplusInput {
  donorSiteId: string;
  item: string;
  category: SurplusCategory;
  kg: number;
  readyAt: string;
  safeUntil: string;
  needsChill: boolean;
  allergensLabelled: boolean;
  allergens: string | null;
}

export async function postSurplus(
  store: DataStore<Schema>,
  user: Person,
  input: PostSurplusInput,
): Promise<Surplus> {
  const item = input.item.trim();
  if (item.length < 2) throw new RuleError('Item name must be at least 2 characters.');
  if (!Number.isFinite(input.kg) || input.kg <= 0 || input.kg > 200) {
    throw new RuleError('Weight must be between 0.5 and 200 kg.');
  }
  if (new Date(input.safeUntil).getTime() <= new Date(input.readyAt).getTime()) {
    throw new RuleError('Safe-until time must be after ready time.');
  }
  return store.repo('Surplus').create({
    id: crypto.randomUUID(),
    donorSiteId: input.donorSiteId,
    ownerSub: user.sub,
    item,
    category: input.category,
    kg: Number(input.kg.toFixed(1)),
    readyAt: input.readyAt,
    safeUntil: input.safeUntil,
    needsChill: input.needsChill,
    allergensLabelled: input.allergensLabelled,
    allergens: input.allergens?.trim() ? input.allergens.trim() : null,
    charityId: null,
    status: 'posted',
  });
}

export async function matchPostToCharity(
  store: DataStore<Schema>,
  user: Person,
  surplusId: string,
  charityId: string,
  now: Date = new Date(),
): Promise<Surplus> {
  if (!user.isAdmin) throw new PermissionError('Only coordinators can match surplus to charities.');
  const snap = await loadSnapshot(store);
  const post = snap.surplus.find((s) => s.id === surplusId);
  const charity = snap.charities.find((c) => c.id === charityId);
  if (!post || !charity) throw new RuleError('Surplus post or charity not found.');
  const site = snap.sites.find((d) => d.id === post.donorSiteId);
  if (!site) throw new RuleError('Donor site not found.');

  const rem = charityRemainingKg(charity, snap.surplus, now, post.id);
  const check = feasible(post, site, charity, { now, remainingKg: rem });
  if (!check.ok) {
    throw new RuleError(check.reasons[0] ?? 'Match is not feasible.');
  }

  return store.repo('Surplus').update(post.id, { charityId: charity.id, status: 'matched' });
}

export async function createRunFromMatched(
  store: DataStore<Schema>,
  user: Person,
  surplusIds: string[],
  now: Date = new Date(),
): Promise<{ run: Run; stops: RunStop[] }> {
  if (!user.isAdmin) throw new PermissionError('Only coordinators can build runs.');
  const snap = await loadSnapshot(store);
  const siteById = new Map(snap.sites.map((s) => [s.id, s]));
  const charityById = new Map(snap.charities.map((c) => [c.id, c]));

  const pairs = surplusIds
    .map((id) => snap.surplus.find((s) => s.id === id))
    .filter((s): s is Surplus => !!s && !!s.charityId)
    .map((s) => ({
      surplus: s,
      site: siteById.get(s.donorSiteId)!,
      charity: charityById.get(s.charityId!)!,
    }))
    .filter((p) => p.site && p.charity);

  if (pairs.length === 0) throw new RuleError('Select at least one matched post to build a run.');

  const plan = planRoute(pairs, DEPOT, now);
  if (!plan.ok) {
    throw new RuleError(plan.failedStop?.reason ?? 'Route is not feasible within time windows.');
  }

  const run = await store.repo('Run').create({
    id: crypto.randomUUID(),
    day: now.toISOString(),
    driverSub: null,
    driverName: null,
    status: 'offered',
    plannedKm: plan.totalKm,
  });

  const stops: RunStop[] = [];
  for (const st of plan.stops) {
    const created = await store.repo('RunStop').create({
      id: crypto.randomUUID(),
      runId: run.id,
      seq: st.seq,
      kind: st.kind,
      surplusId: st.surplusId,
      placeName: st.placeName,
      eta: st.eta.toISOString(),
      doneAt: null,
    });
    stops.push(created);
  }
  return { run, stops };
}

export async function claimRun(store: DataStore<Schema>, user: Person, runId: string): Promise<Run> {
  const run = await store.repo('Run').get(runId);
  if (!run) throw new RuleError('Run not found.');
  if (run.status !== 'offered') throw new RuleError('Only offered runs can be claimed.');
  return store.repo('Run').update(run.id, {
    driverSub: user.sub,
    driverName: user.displayName,
    status: 'claimed',
  });
}

export async function startRun(store: DataStore<Schema>, user: Person, runId: string): Promise<Run> {
  const run = await store.repo('Run').get(runId);
  if (!run) throw new RuleError('Run not found.');
  if (run.driverSub !== user.sub && !user.isAdmin) {
    throw new PermissionError('Only the assigned driver can start this run.');
  }
  return store.repo('Run').update(run.id, { status: 'active' });
}

export async function completeStop(
  store: DataStore<Schema>,
  user: Person,
  stopId: string,
  now: Date = new Date(),
): Promise<RunStop> {
  const stop = await store.repo('RunStop').get(stopId);
  if (!stop) throw new RuleError('Stop not found.');
  const run = await store.repo('Run').get(stop.runId);
  if (!run) throw new RuleError('Run not found.');
  if (run.driverSub !== user.sub && !user.isAdmin) {
    throw new PermissionError('Only the assigned driver can complete stops.');
  }

  const updated = await store.repo('RunStop').update(stop.id, { doneAt: now.toISOString() });
  await store.repo('Surplus').update(stop.surplusId, {
    status: stop.kind === 'pickup' ? 'picked' : 'delivered',
  });

  const allStops = (await store.repo('RunStop').list()).filter((s) => s.runId === run.id);
  const allDone = allStops.every((s) => s.id === stop.id || !!s.doneAt);
  if (allDone) {
    await store.repo('Run').update(run.id, { status: 'done' });
  } else if (run.status === 'claimed') {
    await store.repo('Run').update(run.id, { status: 'active' });
  }
  return updated;
}

export async function saveCharity(
  store: DataStore<Schema>,
  user: Person,
  charity: Omit<Charity, 'id'> & { id?: string },
): Promise<Charity> {
  if (!user.isAdmin) throw new PermissionError('Only coordinators can edit charities.');
  if (charity.id) {
    return store.repo('Charity').update(charity.id, charity);
  }
  return store.repo('Charity').create({ ...charity, id: crypto.randomUUID() });
}
