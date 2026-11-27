import { useCallback, useMemo } from 'react';

import { useAsync } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  DataState,
  Meter,
  PageHeader,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { charityRemainingKg, isCharityOpenAt } from '../domain/rules';
import { loadSnapshot } from '../domain/store';
import type { Schema } from '../model';

export function CharitiesPage() {
  const { store } = useApp<Schema>();
  const load = useCallback(() => loadSnapshot(store), [store]);
  const state = useAsync(load, [load]);
  const now = useMemo(() => new Date(), [state.data]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader title="Charity roster" subtitle="Receiving windows, cold storage, and daily remaining capacity" />

      <DataState state={state}>
        {(snap) => {
          const totalCap = snap.charities.reduce((s, c) => s + c.capacityKg, 0);
          const totalRem = snap.charities.reduce((s, c) => s + charityRemainingKg(c, snap.surplus, now), 0);

          return (
            <div className="space-y-6">
              <StatStrip>
                <Stat label="Partner charities" value={String(snap.charities.length)} />
                <Stat label="With fridge" value={String(snap.charities.filter((c) => c.hasFridge).length)} />
                <Stat label="Remaining capacity" value={`${totalRem.toFixed(0)} / ${totalCap.toFixed(0)} kg`} />
              </StatStrip>

              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Charity</Th>
                      <Th>Hours</Th>
                      <Th>Accepts</Th>
                      <Th>Cold storage</Th>
                      <Th numeric>Remaining kg</Th>
                      <Th>Status</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {snap.charities.map((c) => {
                      const rem = charityRemainingKg(c, snap.surplus, now);
                      const open = isCharityOpenAt(c, now);
                      const usedPct = c.capacityKg > 0 ? Math.round(((c.capacityKg - rem) / c.capacityKg) * 100) : 0;
                      return (
                        <Tr key={c.id}>
                          <Td className="font-medium text-fg">{c.name}</Td>
                          <Td className="font-mono text-xs">
                            {c.opensAt}–{c.closesAt}
                          </Td>
                          <Td className="text-xs text-muted">{c.accepts.replace(/,/g, ', ')}</Td>
                          <Td>
                            <div className="flex gap-1.5">
                              <Badge tone={c.hasFridge ? 'ok' : 'neutral'}>
                                {c.hasFridge ? 'Fridge' : 'Ambient'}
                              </Badge>
                              {c.hasFreezer && <Badge tone="ok">Freezer</Badge>}
                            </div>
                          </Td>
                          <Td numeric>
                            <div className="flex flex-col items-end gap-1">
                              <span className="font-mono text-xs">
                                {rem.toFixed(1)} / {c.capacityKg}
                              </span>
                              <div className="w-24">
                                <Meter value={usedPct} max={100} />
                              </div>
                            </div>
                          </Td>
                          <Td>
                            <Badge tone={open ? 'ok' : 'bad'}>{open ? 'Open' : 'Closed'}</Badge>
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </Table>
              </TableWrap>
            </div>
          );
        }}
      </DataState>
    </div>
  );
}
