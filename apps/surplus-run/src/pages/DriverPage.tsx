import { useCallback, useState } from 'react';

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

import { formatHHMM, mealsForKg } from '../domain/rules';
import { claimRun, completeStop, loadSnapshot, startRun } from '../domain/store';
import type { Schema } from '../model';

export function DriverPage() {
  const { store, me } = useApp<Schema>();
  const load = useCallback(() => loadSnapshot(store), [store]);
  const state = useAsync(load, [load]);
  usePolling(state.reload, 5000);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function onClaim(runId: string) {
    setErr(null);
    setBusyId(runId);
    try {
      await claimRun(store, me, runId);
      await state.reload();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Could not claim run.');
    } finally {
      setBusyId(null);
    }
  }

  async function onStart(runId: string) {
    setErr(null);
    setBusyId(runId);
    try {
      await startRun(store, me, runId);
      await state.reload();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Could not start run.');
    } finally {
      setBusyId(null);
    }
  }

  async function onCompleteStop(stopId: string) {
    setErr(null);
    setBusyId(stopId);
    try {
      await completeStop(store, me, stopId, new Date());
      await state.reload();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Could not complete stop.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <PageHeader title="Driver's lantern" subtitle="Mobile run sheet · pickups always precede drop-offs" />
      {err && <InlineError error={err} />}

      <DataState state={state}>
        {(snap) => {
          const surplusById = new Map(snap.surplus.map((s) => [s.id, s]));
          return (
            <div className="space-y-6">
              <StatStrip>
                <Stat label="Active runs" value={String(snap.runs.filter((r) => r.status === 'active').length)} />
                <Stat label="Offered runs" value={String(snap.runs.filter((r) => r.status === 'offered').length)} />
                <Stat
                  label="Pending stops"
                  value={String(snap.stops.filter((st) => st.seq <= 4 && !st.doneAt).length)}
                />
              </StatStrip>

              <div className="space-y-4">
                {snap.runs.map((run) => {
                  const runStops = snap.stops
                    .filter((st) => st.runId === run.id && st.seq <= 4)
                    .sort((a, b) => a.seq - b.seq);
                  const canDrive = run.driverSub === me.sub || me.isAdmin;

                  return (
                    <Section
                      key={run.id}
                      title={`Run ${run.id.replace('run-', '')}`}
                      description={`${run.plannedKm.toFixed(1)} km · ${run.driverName ?? 'Unclaimed'}`}
                      actions={
                        run.status === 'offered' ? (
                          <Button size="sm" disabled={busyId === run.id} onClick={() => onClaim(run.id)}>
                            Claim run
                          </Button>
                        ) : run.status === 'claimed' && canDrive ? (
                          <Button size="sm" disabled={busyId === run.id} onClick={() => onStart(run.id)}>
                            Start run
                          </Button>
                        ) : (
                          <Badge tone={run.status === 'active' ? 'ok' : 'neutral'}>{run.status}</Badge>
                        )
                      }
                    >
                      <ol className="space-y-2">
                        {runStops.map((st) => {
                          const sur = surplusById.get(st.surplusId);
                          return (
                            <li
                              key={st.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface p-3"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-semibold text-accent-11">#{st.seq}</span>
                                  <Badge tone={st.kind === 'pickup' ? 'warn' : 'ok'}>{st.kind}</Badge>
                                  <span className="text-sm font-medium text-fg">{st.placeName}</span>
                                </div>
                                <div className="mt-0.5 font-mono text-xs text-muted">
                                  ETA {formatHHMM(st.eta)}
                                  {sur
                                    ? ` · ${sur.item} (${sur.kg} kg · ${mealsForKg(sur.kg).toFixed(1)} meals)`
                                    : ''}
                                </div>
                              </div>

                              {st.doneAt ? (
                                <Badge tone="ok">Done {formatHHMM(st.doneAt)}</Badge>
                              ) : canDrive && (run.status === 'active' || run.status === 'claimed') ? (
                                <Button size="sm" disabled={busyId === st.id} onClick={() => onCompleteStop(st.id)}>
                                  Mark {st.kind === 'pickup' ? 'picked' : 'delivered'}
                                </Button>
                              ) : (
                                <Badge tone="neutral">Scheduled</Badge>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </Section>
                  );
                })}
              </div>

              {snap.runs.length === 0 && <Callout tone="neutral" title="No runs scheduled yet." />}
            </div>
          );
        }}
      </DataState>
    </div>
  );
}
