import { useCallback, useMemo, useState } from 'react';

import { useAsync } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Callout,
  Checkbox,
  DataState,
  Field,
  InlineError,
  Input,
  PageHeader,
  Section,
  Select,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { CATEGORIES, CATEGORY_LABELS, MAX_UNCHILLED_MIN, MEAL_KG, SAFETY_MARGIN_MIN } from '../domain/config';
import { effectiveStatus, mealsForKg, minutesLeft } from '../domain/rules';
import { loadSnapshot, postSurplus } from '../domain/store';
import type { Schema, SurplusCategory } from '../model';

export function PostSurplusPage() {
  const { store, me } = useApp<Schema>();
  const load = useCallback(() => loadSnapshot(store), [store]);
  const state = useAsync(load, [load]);

  const [siteId, setSiteId] = useState('');
  const [item, setItem] = useState('');
  const [category, setCategory] = useState<SurplusCategory>('prepared');
  const [kg, setKg] = useState('10.8');
  const [safeHours, setSafeHours] = useState('4');
  const [needsChill, setNeedsChill] = useState(true);
  const [allergensLabelled, setAllergensLabelled] = useState(true);
  const [allergens, setAllergens] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const sites = state.data?.sites ?? [];
  const activeSiteId = siteId || sites.find((s) => s.ownerSub === me.sub)?.id || sites[0]?.id || '';

  const parsedKg = Number(kg) || 0;
  const estMeals = mealsForKg(parsedKg);
  const needsAllergenLabel = category === 'prepared' || category === 'baked';

  const myPosts = useMemo(() => {
    const all = state.data?.surplus ?? [];
    return me.isAdmin ? all : all.filter((s) => s.ownerSub === me.sub);
  }, [state.data, me]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setOkMsg(null);
    setBusy(true);
    try {
      const now = new Date();
      const hrs = Math.max(1, Number(safeHours) || 3);
      await postSurplus(store, me, {
        donorSiteId: activeSiteId,
        item,
        category,
        kg: parsedKg,
        readyAt: now.toISOString(),
        safeUntil: new Date(now.getTime() + hrs * 3_600_000).toISOString(),
        needsChill,
        allergensLabelled,
        allergens: allergens.trim() || null,
      });
      setItem('');
      setAllergens('');
      setOkMsg('Surplus posted to the lantern map.');
      await state.reload();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Could not post surplus.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Post surplus"
        subtitle={`Safe-until guidance: ${SAFETY_MARGIN_MIN} min arrival margin · ${MAX_UNCHILLED_MIN} min chilled limit`}
      />

      <DataState state={state}>
        {() => (
          <div className="space-y-6">
            <StatStrip>
              <Stat label="Estimated meals" value={estMeals.toFixed(1)} />
              <Stat label="Meal convention" value={`${MEAL_KG} kg`} />
              <Stat label="Safety margin" value={`${SAFETY_MARGIN_MIN} min`} />
              <Stat label="Chilled limit" value={`${MAX_UNCHILLED_MIN} min`} />
            </StatStrip>

            <Section title="New surplus lot">
              <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
                <Field label="Donor site" htmlFor="sur-site">
                  <Select id="sur-site" value={activeSiteId} onChange={(e) => setSiteId(e.target.value)}>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.pickupFrom}–{s.pickupTo})
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Item description" htmlFor="sur-item">
                  <Input
                    id="sur-item"
                    value={item}
                    onChange={(e) => setItem(e.target.value)}
                    placeholder="e.g. Roasted root vegetable trays"
                    required
                  />
                </Field>

                <Field label="Category" htmlFor="sur-cat">
                  <Select
                    id="sur-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SurplusCategory)}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Weight (kg)" htmlFor="sur-kg">
                  <Input
                    id="sur-kg"
                    type="number"
                    step="0.1"
                    min="0.5"
                    max="200"
                    value={kg}
                    onChange={(e) => setKg(e.target.value)}
                    required
                  />
                </Field>

                <Field label="Safe for (hours from now)" htmlFor="sur-hours">
                  <Input
                    id="sur-hours"
                    type="number"
                    step="0.5"
                    min="1"
                    max="24"
                    value={safeHours}
                    onChange={(e) => setSafeHours(e.target.value)}
                    required
                  />
                </Field>

                <Field label="Allergens (optional)" htmlFor="sur-allergens">
                  <Input
                    id="sur-allergens"
                    value={allergens}
                    onChange={(e) => setAllergens(e.target.value)}
                    placeholder="wheat, milk, celery"
                  />
                </Field>

                <div className="flex flex-wrap items-center gap-6 sm:col-span-2">
                  <Checkbox
                    checked={needsChill}
                    onChange={(checked) => setNeedsChill(checked)}
                    label="Requires cold-box / fridge"
                  />
                  <Checkbox
                    checked={allergensLabelled}
                    onChange={(checked) => setAllergensLabelled(checked)}
                    label="Allergens clearly labelled on trays"
                  />
                </div>

                {needsAllergenLabel && !allergensLabelled && (
                  <div className="sm:col-span-2">
                    <Callout tone="warn" title="Allergen label required before matching">
                      Prepared and baked items without allergen labels can be logged, but the Matching desk will block
                      them until labelled.
                    </Callout>
                  </div>
                )}

                {err && (
                  <div className="sm:col-span-2">
                    <InlineError error={err} />
                  </div>
                )}
                {okMsg && (
                  <div className="sm:col-span-2">
                    <Callout tone="ok" title={okMsg} />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <Button type="submit" disabled={busy}>
                    {busy ? 'Posting…' : 'Post surplus lot'}
                  </Button>
                </div>
              </form>
            </Section>

            <Section title="Your posted lots">
              <TableWrap>
                <Table>
                  <thead>
                    <Tr>
                      <Th>Item</Th>
                      <Th>Category</Th>
                      <Th numeric>Kg</Th>
                      <Th numeric>Meals</Th>
                      <Th numeric>Time left</Th>
                      <Th>Status</Th>
                    </Tr>
                  </thead>
                  <tbody>
                    {myPosts.map((s) => {
                      const now = new Date();
                      const st = effectiveStatus(s, now);
                      return (
                        <Tr key={s.id}>
                          <Td className="font-medium text-fg">{s.item}</Td>
                          <Td>{CATEGORY_LABELS[s.category]}</Td>
                          <Td numeric>{s.kg.toFixed(1)}</Td>
                          <Td numeric>{mealsForKg(s.kg).toFixed(1)}</Td>
                          <Td numeric>{minutesLeft(s, now)} min</Td>
                          <Td>
                            <Badge tone={st === 'delivered' ? 'ok' : st === 'expired' ? 'bad' : 'neutral'}>
                              {st}
                            </Badge>
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </Table>
              </TableWrap>
            </Section>
          </div>
        )}
      </DataState>
    </div>
  );
}
