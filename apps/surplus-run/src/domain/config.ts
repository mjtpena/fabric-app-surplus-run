/**
 * Domain constants and thresholds for Surplus Run (Day 4.7).
 * Single source of truth used by pure rules, UI, and About page.
 */

/** Minimum minutes before safeUntil that a delivery must arrive. */
export const SAFETY_MARGIN_MIN = 60;

/** Maximum minutes chilled food may spend between pickup and drop-off (the two-hour rule). */
export const MAX_UNCHILLED_MIN = 120;

/** Published meal-weight convention: kilograms of rescued food per meal. */
export const MEAL_KG = 0.54;

/** Distance penalty per kilometre in matching score = meals - km * KM_PENALTY. */
export const KM_PENALTY = 1.5;

/** Maximum payload of a volunteer van in kilograms. */
export const VAN_KG = 120;

/** Average urban van speed in km/h for ETA estimation. */
export const VAN_SPEED_KMH = 30;

/** Handling time per pickup or drop-off stop in minutes. */
export const SERVICE_STOP_MIN = 6;

/** Unmatched posts expiring within this many minutes appear in coordinator Today. */
export const URGENT_WINDOW_MIN = 90;

/** Charities closing within this many minutes with a pending delivery appear in Today. */
export const CLOSING_SOON_MIN = 60;

/** Map halo scaling: 0..HALO_MAX_MIN minutes maps linearly to HALO_MIN_R..HALO_MAX_R px. */
export const HALO_MAX_MIN = 360;
export const HALO_MIN_R = 10;
export const HALO_MAX_R = 34;

/** Town depot coordinates (km) where volunteer vans depart. */
export const DEPOT = { xKm: 5.0, yKm: 5.0, name: 'Lantern Depot' } as const;

export const CATEGORIES = ['baked', 'produce', 'dairy', 'prepared', 'packaged'] as const;

export const CATEGORY_LABELS: Record<(typeof CATEGORIES)[number], string> = {
  baked: 'Baked goods',
  produce: 'Fresh produce',
  dairy: 'Dairy & chilled',
  prepared: 'Prepared meals',
  packaged: 'Packaged pantry',
};
