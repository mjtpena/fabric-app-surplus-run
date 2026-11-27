import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAsync, usePolling } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  DataState,
  FloatingPanel,
  Legend,
  LensBar,
  StagePage,
  Table,
  TableWrap,
  Td,
  Th,
  TodayPanel,
  Tr,
  ViewAsSwitch,
  ViewToggle,
  type StageView,
  type TodayItem,
} from '@x10/shared/ui';

import { LanternRouteSvg, type MapLens, type ViewRole } from '../components/LanternRouteSvg';
import { CATEGORY_LABELS, CLOSING_SOON_MIN, URGENT_WINDOW_MIN } from '../domain/config';
import {
  charityRemainingKg,
  effectiveStatus,
  formatHHMM,
  haloRadiusForMinutes,
  mealsForKg,
  minutesLeft,
  parseHHMMOnDay,
} from '../domain/rules';
import { loadSnapshot } from '../domain/store';
import type { Schema } from '../model';

const LENSES: { value: MapLens; label: string; swatch: string }[] = [
  { value: 'time', label: 'Time left', swatch: 'var(--accent-9)' },
  { value: 'category', label: 'Category', swatch: '#a855f7' },
  { value: 'kg', label: 'Kilograms', swatch: '#d99b38' },
  { value: 'chilled', label: 'Chilled', swatch: '#38bdf8' },
  { value: 'meals', label: 'Meals saved', swatch: '#65a30d' },
];

const ROLES: { value: ViewRole; label: string }[] = [
  { value: 'coordinator', label: 'Coordinator' },
  { value: 'donor', label: 'Donor' },
  { value: 'driver', label: 'Driver' },
];

export function HomePage() {
  const { store, me } = useApp<Schema>();
  const navigate = useNavigate();

  const [view, setView] = useState<StageView>('stage');
  const [lens, setLens] = useState<MapLens>('time');
  const [role, setRole] = useState<ViewRole>(() =>
    me.isAdmin ? 'coordinator' : me.sub === 'demo-driver' ? 'driver' : 'donor',
  );
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [timeOffsetMin, setTimeOffsetMin] = useState(0);

  const load = useCallback(() => loadSnapshot(store), [store]);
  const state = useAsync(load, [load]);
  usePolling(state.reload, 5000);

  const now = useMemo(() => new Date(), [state.data]);
  const simNow = useMemo(() => new Date(now.getTime() + timeOffsetMin * 60_000), [now, timeOffsetMin]);

  const snap = state.data;

  const todayItems = useMemo<TodayItem[]>(() => {
    if (!snap) return [];
    const items: TodayItem[] = [];

    const urgent = snap.surplus
      .filter((s) => effectiveStatus(s, simNow) === 'posted' && minutesLeft(s, simNow) <= URGENT_WINDOW_MIN)
      .sort((a, b) => minutesLeft(a, simNow) - minutesLeft(b, simNow));
    for (const s of urgent.slice(0, 2)) {
      items.push({
        id: s.id,
        title: s.item,
        meta: `${minutesLeft(s, simNow)} min left · ${s.kg} kg (${Math.round(mealsForKg(s.kg))} meals)`,
        severity: 'warn',
      });
    }

    const unclaimed = snap.runs.filter((r) => r.status === 'offered');
    for (const r of unclaimed.slice(0, 1)) {
      items.push({
        id: r.id,
        title: `Unclaimed run (${r.plannedKm.toFixed(1)} km)`,
        meta: 'Needs a volunteer driver',
        severity: 'warn',
      });
    }

    for (const c of snap.charities) {
      const closeMs = parseHHMMOnDay(simNow, c.closesAt).getTime();
      const minsToClose = Math.round((closeMs - simNow.getTime()) / 60_000);
      const pending = snap.surplus.some(
        (s) => s.charityId === c.id && (s.status === 'matched' || s.status === 'picked'),
      );
      if (pending && minsToClose > 0 && minsToClose <= CLOSING_SOON_MIN) {
        items.push({
          id: c.id,
          title: `${c.name} closes in ${minsToClose}m`,
          meta: 'Delivery en route',
          severity: 'bad',
        });
      }
    }

    const deliveredMeals = snap.surplus
      .filter((s) => s.status === 'delivered')
      .reduce((sum, s) => sum + mealsForKg(s.kg), 0);
    items.push({
      id: 'meals-week',
      title: `${Math.round(deliveredMeals)} meals delivered`,
      meta: 'View donor receipts & cold-chain logs',
      severity: 'ok',
    });

    return items.slice(0, 5);
  }, [snap, simNow]);

  const focusedSummary = useMemo(() => {
    if (!snap || !focusedId) return null;
    const sur = snap.surplus.find((s) => s.id === focusedId);
    if (sur) {
      const mins = minutesLeft(sur, simNow);
      return {
        title: sur.item,
        subtitle: `${CATEGORY_LABELS[sur.category]} · ${sur.kg} kg · ${mealsForKg(sur.kg).toFixed(1)} meals`,
        meta: `${effectiveStatus(sur, simNow)} · ${mins} min left (halo ${haloRadiusForMinutes(mins)} px)`,
        actionLabel: sur.status === 'posted' ? 'Open Matching Desk' : 'Open Driver Lantern',
        actionTo: sur.status === 'posted' ? '/matching' : '/driver',
      };
    }
    const ch = snap.charities.find((c) => c.id === focusedId);
    if (ch) {
      const rem = charityRemainingKg(ch, snap.surplus, simNow);
      return {
        title: ch.name,
        subtitle: `${rem.toFixed(1)} / ${ch.capacityKg} kg free · ${ch.opensAt}–${ch.closesAt}`,
        meta: ch.hasFridge ? 'Fridge available' : 'Ambient only (no fridge)',
        actionLabel: 'Open Charity Roster',
        actionTo: '/charities',
      };
    }
    return null;
  }, [snap, focusedId, simNow]);

  const handleTodaySelect = (item: TodayItem) => {
    if (item.id === 'meals-week') {
      navigate('/receipts');
      return;
    }
    if (item.id.startsWith('run-')) {
      navigate('/driver');
      return;
    }
    setFocusedId(item.id);
  };

  const legendItems = [
    { label: 'Donor window (halo = time left)', swatch: 'var(--accent-9)' },
    { label: 'Charity lamp (brightness = capacity)', swatch: '#d97706' },
    { label: 'Chilled cold-box item', swatch: '#38bdf8' },
    { label: 'Expired (gutted halo)', swatch: 'var(--fg-muted)' },
  ];

  const totalMeals = snap
    ? Math.round(snap.surplus.reduce((sum, s) => sum + mealsForKg(s.kg), 0))
    : 0;

  return (
    <DataState state={state}>
      {(data) => (
        <StagePage
          label="Lantern route map"
          view={view}
          title="The lantern route"
          meta={`${data.surplus.length} posts · ${totalMeals} meals · ${formatHHMM(simNow)}`}
          breadcrumb={[{ label: 'Town map', onClick: () => setFocusedId(null) }]}
          topRight={
            <ViewToggle value={view} onChange={setView} stageLabel="Map" glass={view === 'stage'} />
          }
          lenses={<LensBar lenses={LENSES} value={lens} onChange={setLens} />}
          legend={<Legend title="Lantern key" items={legendItems} collapsible />}
          bottomRight={<ViewAsSwitch options={ROLES} value={role} onChange={setRole} />}
          side={
            <TodayPanel
              bare
              items={todayItems}
              activeId={focusedId ?? undefined}
              onSelect={handleTodaySelect}
            />
          }
          sideCount={todayItems.length}
          stage={
            <div className="relative h-full w-full">
              <div className="h-full w-full lg:w-[calc(100%-var(--side-w,0px))]">
                <LanternRouteSvg
                  charities={data.charities}
                  sites={data.sites}
                  surplus={data.surplus}
                  runs={data.runs}
                  stops={data.stops}
                  now={now}
                  timeOffsetMin={timeOffsetMin}
                  lens={lens}
                  role={role}
                  userSub={me.sub}
                  focusedId={focusedId}
                  onSelect={setFocusedId}
                />
              </div>

              <FloatingPanel className="bottom-16 left-4 z-20 flex items-center gap-3 px-3 py-2">
                <label htmlFor="route-time-slider" className="text-xs font-medium text-muted">
                  Clock {timeOffsetMin === 0 ? 'now' : `+${timeOffsetMin}m`}
                </label>
                <input
                  id="route-time-slider"
                  data-testid="time-slider"
                  type="range"
                  min={0}
                  max={90}
                  step={5}
                  value={timeOffsetMin}
                  onChange={(e) => setTimeOffsetMin(Number(e.target.value))}
                  className="w-28 accent-[var(--accent-9)] sm:w-36"
                />
              </FloatingPanel>

              {focusedSummary && (
                <FloatingPanel className="bottom-16 right-4 z-20 max-w-xs p-3 lg:right-[calc(var(--side-w,0px)+1rem)]">
                  <div className="text-sm font-semibold text-fg">{focusedSummary.title}</div>
                  <div className="mt-0.5 text-xs text-muted">{focusedSummary.subtitle}</div>
                  <div className="mt-1 font-mono text-xs text-accent-11">{focusedSummary.meta}</div>
                  <div className="mt-2 flex items-center gap-2">
                    <Button size="sm" onClick={() => navigate(focusedSummary.actionTo)}>
                      {focusedSummary.actionLabel}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setFocusedId(null)}>
                      Close
                    </Button>
                  </div>
                </FloatingPanel>
              )}
            </div>
          }
          list={
            <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
              <div>
                <h2 className="mb-2 text-base font-semibold text-fg">Surplus posts</h2>
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Item</Th>
                        <Th>Category</Th>
                        <Th numeric>Kg</Th>
                        <Th numeric>Meals</Th>
                        <Th numeric>Time left</Th>
                        <Th numeric>Halo</Th>
                        <Th>Status</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {data.surplus.map((s) => {
                        const st = effectiveStatus(s, simNow);
                        const mins = minutesLeft(s, simNow);
                        return (
                          <Tr key={s.id} data-testid={`list-surplus-${s.id}`}>
                            <Td className="font-medium text-fg">
                              {s.item}
                              {s.needsChill && <span className="ml-2 text-xs text-muted">(chilled)</span>}
                            </Td>
                            <Td>{CATEGORY_LABELS[s.category]}</Td>
                            <Td numeric>{s.kg.toFixed(1)}</Td>
                            <Td numeric>{mealsForKg(s.kg).toFixed(1)}</Td>
                            <Td numeric data-testid={`list-minutes-${s.id}`}>
                              {mins} min
                            </Td>
                            <Td numeric>{haloRadiusForMinutes(mins)} px</Td>
                            <Td>
                              <Badge
                                tone={
                                  st === 'delivered'
                                    ? 'ok'
                                    : st === 'expired'
                                      ? 'bad'
                                      : st === 'posted'
                                        ? 'warn'
                                        : 'neutral'
                                }
                              >
                                {st}
                              </Badge>
                            </Td>
                          </Tr>
                        );
                      })}
                    </tbody>
                  </Table>
                </TableWrap>
              </div>

              <div>
                <h2 className="mb-2 text-base font-semibold text-fg">Volunteer runs</h2>
                <TableWrap>
                  <Table>
                    <thead>
                      <Tr>
                        <Th>Run</Th>
                        <Th>Driver</Th>
                        <Th numeric>Planned km</Th>
                        <Th>Status</Th>
                      </Tr>
                    </thead>
                    <tbody>
                      {data.runs.map((r) => (
                        <Tr key={r.id}>
                          <Td className="font-mono text-xs">{r.id}</Td>
                          <Td>{r.driverName ?? 'Unclaimed'}</Td>
                          <Td numeric>{r.plannedKm.toFixed(1)}</Td>
                          <Td>
                            <Badge tone={r.status === 'active' ? 'ok' : r.status === 'offered' ? 'warn' : 'neutral'}>
                              {r.status}
                            </Badge>
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </TableWrap>
              </div>
            </div>
          }
        />
      )}
    </DataState>
  );
}
