import { useCallback, useMemo, useState } from 'react';

import { useAsync, usePolling } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Callout,
  DataState,
  InlineError,
  PageHeader,
  Section,
  Stat,
  StatStrip,
} from '@x10/shared/ui';

import { CATEGORY_LABELS, MAX_UNCHILLED_MIN } from '../domain/config';
import { charityRemainingKg, effectiveStatus, feasible, matchSurplus, mealsForKg, minutesLeft } from '../domain/rules';
import { createRunFromMatched, loadSnapshot, matchPostToCharity } from '../domain/store';
import type { Schema } from '../model';

export function MatchingPage() {
  const { store, me } = useApp<Schema>();
  const load = useCallback(() => loadSnapshot(store), [store]);
  const state = useAsync(load, [load]);
  usePolling(state.reload, 5000);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const now = useMemo(() => new Date(), [state.data]);
  const snap = state.data;

  const siteById = useMemo(() => new Map((snap?.sites ?? []).map((s) => [s.id, s])), [snap]);

  const openPosts = useMemo(
    () =>
      (snap?.surplus ?? [])
        .filter((s) => effectiveStatus(s, now) === 'posted')
        .sort((a, b) => new Date(a.safeUntil).getTime() - new Date(b.safeUntil).getTime()),
    [snap, now],
  );

  const suggested = useMemo(() => {
    if (!snap) return null;
    return matchSurplus(snap.surplus, siteById, snap.charities, now, snap.surplus);
  }, [snap, siteById, now]);

  async function onMatch(surplusId: string, charityId: string) {
    setErr(null);
    setMsg(null);
    setBusyId(`${surplusId}:${charityId}`);
    try {
      await matchPostToCharity(store, me, surplusId, charityId, now);
      setMsg('Surplus matched to charity.');
      await state.reload();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Match failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function onAutoMatchAndRun() {
    if (!suggested || suggested.assignments.length === 0) return;
    setErr(null);
    setMsg(null);
    setBusyId('auto');
    try {
      const matchedIds: string[] = [];
      for (const a of suggested.assignments.slice(0, 3)) {
        await matchPostToCharity(store, me, a.surplusId, a.charityId, now);
        matchedIds.push(a.surplusId);
      }
      const { run } = await createRunFromMatched(store, me, matchedIds, now);
      setMsg(`Matched ${matchedIds.length} posts and offered run (${run.plannedKm.toFixed(1)} km).`);
      await state.reload();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Auto-match failed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Matching desk"
        subtitle="Feasible charities per post with explicit reasons for every rejection"
        actions={
          me.isAdmin && suggested && suggested.assignments.length > 0 ? (
            <Button onClick={onAutoMatchAndRun} disabled={busyId === 'auto'}>
              {busyId === 'auto' ? 'Routing…' : `Auto-match & offer run (${Math.min(3, suggested.assignments.length)})`}
            </Button>
          ) : undefined
        }
      />

      {err && <InlineError error={err} />}
      {msg && <Callout tone="ok" title={msg} />}

      <DataState state={state}>
        {(data) => (
          <div className="space-y-6">
            <StatStrip>
              <Stat label="Open posts" value={String(openPosts.length)} />
              <Stat label="Feasible matches" value={String(suggested?.assignments.length ?? 0)} />
              <Stat label="Blocked posts" value={String(suggested?.unmatched.length ?? 0)} />
              <Stat label="Best score" value={suggested ? suggested.totalScore.toFixed(1) : '0'} />
            </StatStrip>

            <div className="space-y-4">
              {openPosts.map((post) => {
                const site = siteById.get(post.donorSiteId);
                if (!site) return null;
                const waitedMin = Math.max(0, Math.round((now.getTime() - new Date(post.readyAt).getTime()) / 60_000));
                const evaluations = data.charities.map((c) => {
                  const rem = charityRemainingKg(c, data.surplus, now, post.id);
                  const transitOverride = post.needsChill && waitedMin > MAX_UNCHILLED_MIN ? waitedMin + 15 : undefined;
                  return {
                    charity: c,
                    res: feasible(post, site, c, {
                      now,
                      remainingKg: rem,
                      transitMinOverride: transitOverride,
                    }),
                  };
                });

                const feasibleList = evaluations.filter((e) => e.res.ok).sort((a, b) => b.res.score - a.res.score);
                const rejectedList = evaluations.filter((e) => !e.res.ok);

                return (
                  <Section
                    key={post.id}
                    title={post.item}
                    description={`${CATEGORY_LABELS[post.category]} · ${post.kg} kg (${mealsForKg(post.kg).toFixed(1)} meals) · ${minutesLeft(post, now)} min left · ${site.name}`}
                  >
                    <div className="space-y-3" data-testid={`match-card-${post.id}`}>
                      {feasibleList.length === 0 ? (
                        <Callout tone="warn" title="Cannot be matched">
                          {rejectedList[0]?.res.reasons.join(' ')}
                        </Callout>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {feasibleList.map(({ charity, res }) => (
                            <div
                              key={charity.id}
                              className="flex items-center justify-between rounded-lg border border-border bg-surface p-3"
                            >
                              <div>
                                <div className="text-sm font-medium text-fg">{charity.name}</div>
                                <div className="font-mono text-xs text-muted">
                                  {res.distanceKm} km · {res.transitMin} min · score {res.score}
                                </div>
                              </div>
                              {me.isAdmin ? (
                                <Button
                                  size="sm"
                                  disabled={busyId === `${post.id}:${charity.id}`}
                                  onClick={() => onMatch(post.id, charity.id)}
                                >
                                  Match
                                </Button>
                              ) : (
                                <Badge tone="ok">Feasible</Badge>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {rejectedList.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <div className="text-xs font-medium text-muted">Infeasible charities</div>
                          <ul className="space-y-1 text-xs text-muted">
                            {rejectedList.slice(0, 3).map(({ charity, res }) => (
                              <li key={charity.id}>
                                <span className="font-medium text-fg">{charity.name}:</span> {res.reasons[0]}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </Section>
                );
              })}
            </div>
          </div>
        )}
      </DataState>
    </div>
  );
}
