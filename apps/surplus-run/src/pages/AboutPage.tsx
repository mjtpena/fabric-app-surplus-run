import { Callout, PageHeader, Section, Stat, StatStrip } from '@x10/shared/ui';

import {
  KM_PENALTY,
  MAX_UNCHILLED_MIN,
  MEAL_KG,
  SAFETY_MARGIN_MIN,
  URGENT_WINDOW_MIN,
  VAN_KG,
  VAN_SPEED_KMH,
} from '../domain/config';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <PageHeader title="About Surplus Run" subtitle="Day 4.7 · Food donation routing & cold-chain safety" />

      <Section title="What it does">
        <p className="text-sm leading-relaxed text-fg">
          After a winter fair, catering order, or community exchange, good food often spoils while organisers phone
          charities that have no fridge space or close at four. Surplus Run lets donors post surplus with its safe-until
          time, matches each lot to charities that can legally and practically accept it, routes a volunteer van through
          pickups and drop-offs inside every time window, and records meal receipts.
        </p>
      </Section>

      <Section title="Rules & thresholds">
        <StatStrip>
          <Stat label="Meal weight" value={`${MEAL_KG} kg`} />
          <Stat label="Chilled limit" value={`${MAX_UNCHILLED_MIN} min`} />
          <Stat label="Safety margin" value={`${SAFETY_MARGIN_MIN} min`} />
          <Stat label="Van capacity" value={`${VAN_KG} kg`} />
        </StatStrip>

        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-fg">
          <li>
            <strong>Two-hour cold-chain rule:</strong> chilled items may spend at most {MAX_UNCHILLED_MIN} minutes
            between pickup and drop-off, and require a receiving charity with a fridge.
          </li>
          <li>
            <strong>Allergen labelling:</strong> prepared and baked items must have allergens labelled before they can
            be matched.
          </li>
          <li>
            <strong>Safety margin:</strong> every delivery must arrive at least {SAFETY_MARGIN_MIN} minutes before the
            post&apos;s safe-until time and while the charity is open.
          </li>
          <li>
            <strong>Matching & routing:</strong> earliest-deadline-first matching maximises meals saved minus{' '}
            {KM_PENALTY} × km with a local swap pass; cheapest-insertion routing plans pickups before drop-offs at{' '}
            {VAN_SPEED_KMH} km/h within {VAN_KG} kg van capacity.
          </li>
          <li>
            <strong>Urgent window:</strong> unmatched posts expiring within {URGENT_WINDOW_MIN} minutes surface in the
            coordinator&apos;s Today panel.
          </li>
        </ul>
      </Section>

      <Callout tone="neutral" title="Process support notice">
        Surplus Run supports food-rescue coordination and temperature-window tracking. It is not legal, food-safety
        regulatory, or compliance advice; follow local food-donation hygiene standards.
      </Callout>
    </div>
  );
}
