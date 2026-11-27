import { useCallback } from 'react';

import { useAsync } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  DataState,
  PageHeader,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { CATEGORY_LABELS, MAX_UNCHILLED_MIN, MEAL_KG } from '../domain/config';
import { buildDonorReceipts, formatHHMM } from '../domain/rules';
import { loadSnapshot } from '../domain/store';
import type { Schema } from '../model';

export function ReceiptsPage() {
  const { store } = useApp<Schema>();
  const load = useCallback(() => loadSnapshot(store), [store]);
  const state = useAsync(load, [load]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Donor receipts"
        subtitle={`Meals = kg ÷ ${MEAL_KG} kg · chilled limit ${MAX_UNCHILLED_MIN} min out of temperature`}
      />

      <DataState state={state}>
        {(snap) => {
          const receipts = buildDonorReceipts(
            snap.surplus,
            snap.stops,
            new Map(snap.charities.map((c) => [c.id, c])),
            new Map(snap.sites.map((s) => [s.id, s])),
          );
          const totalKg = receipts.reduce((s, r) => s + r.kg, 0);
          const totalMeals = receipts.reduce((s, r) => s + r.meals, 0);

          return (
            <div className="space-y-6">
              <StatStrip>
                <Stat label="Delivered lots" value={String(receipts.length)} />
                <Stat label="Total rescued" value={`${totalKg.toFixed(1)} kg`} />
                <Stat label="Meals recorded" value={totalMeals.toFixed(1)} />
              </StatStrip>

              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Item</Th>
                      <Th>Donor site</Th>
                      <Th>Charity</Th>
                      <Th>Category</Th>
                      <Th numeric>Kg</Th>
                      <Th numeric>Meals</Th>
                      <Th numeric>Out of temp</Th>
                      <Th>Delivered</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {receipts.map((r) => (
                      <Tr key={r.surplusId}>
                        <Td className="font-medium text-fg">{r.item}</Td>
                        <Td>{r.donorSiteName}</Td>
                        <Td>{r.charityName}</Td>
                        <Td>{CATEGORY_LABELS[r.category]}</Td>
                        <Td numeric>{r.kg.toFixed(1)}</Td>
                        <Td numeric>{r.meals.toFixed(1)}</Td>
                        <Td numeric>
                          <Badge tone={r.needsChill && r.outOfTempMin > MAX_UNCHILLED_MIN ? 'bad' : 'ok'}>
                            {r.outOfTempMin} min
                          </Badge>
                        </Td>
                        <Td className="font-mono text-xs">{formatHHMM(r.deliveredAt)}</Td>
                      </Tr>
                    ))}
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
