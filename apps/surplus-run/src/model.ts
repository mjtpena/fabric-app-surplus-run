import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export type SurplusCategory = 'baked' | 'produce' | 'dairy' | 'prepared' | 'packaged';
export type SurplusStatus = 'posted' | 'matched' | 'picked' | 'delivered' | 'expired' | 'declined';
export type RunStatus = 'offered' | 'claimed' | 'active' | 'done';
export type StopKind = 'pickup' | 'dropoff';

export const limits = {
  charityName: { min: 2, max: 80 },
  charityAccepts: { min: 1, max: 120 },
  siteName: { min: 2, max: 80 },
  item: { min: 2, max: 80 },
  allergens: { max: 120 },
  driverName: { max: 100 },
  placeName: { min: 2, max: 80 },
  hhmm: { min: 5, max: 5 },
} as const;

export interface Charity {
  id: string;
  name: string;
  xKm: number;
  yKm: number;
  accepts: string;
  hasFridge: boolean;
  hasFreezer: boolean;
  capacityKg: number;
  opensAt: string;
  closesAt: string;
}

export interface DonorSite {
  id: string;
  name: string;
  ownerSub: string;
  xKm: number;
  yKm: number;
  pickupFrom: string;
  pickupTo: string;
}

export interface Surplus {
  id: string;
  donorSiteId: string;
  ownerSub: string;
  item: string;
  category: SurplusCategory;
  kg: number;
  readyAt: string;
  safeUntil: string;
  needsChill: boolean;
  allergensLabelled: boolean;
  allergens: string | null;
  charityId: string | null;
  status: SurplusStatus;
}

export interface Run {
  id: string;
  day: string;
  driverSub: string | null;
  driverName: string | null;
  status: RunStatus;
  plannedKm: number;
}

export interface RunStop {
  id: string;
  runId: string;
  seq: number;
  kind: StopKind;
  surplusId: string;
  placeName: string;
  eta: string;
  doneAt: string | null;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  Charity: Charity;
  DonorSite: DonorSite;
  Surplus: Surplus;
  Run: Run;
  RunStop: RunStop;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  Charity: {
    name: 'Charity',
    fields: {
      id: 'uuid',
      name: 'text',
      xKm: 'decimal',
      yKm: 'decimal',
      accepts: 'text',
      hasFridge: 'bool',
      hasFreezer: 'bool',
      capacityKg: 'decimal',
      opensAt: 'text',
      closesAt: 'text',
    },
  },
  DonorSite: {
    name: 'DonorSite',
    fields: {
      id: 'uuid',
      name: 'text',
      ownerSub: 'text',
      xKm: 'decimal',
      yKm: 'decimal',
      pickupFrom: 'text',
      pickupTo: 'text',
    },
  },
  Surplus: {
    name: 'Surplus',
    fields: {
      id: 'uuid',
      donorSiteId: 'uuid',
      ownerSub: 'text',
      item: 'text',
      category: 'set',
      kg: 'decimal',
      readyAt: 'date',
      safeUntil: 'date',
      needsChill: 'bool',
      allergensLabelled: 'bool',
      allergens: 'text',
      charityId: 'uuid',
      status: 'set',
    },
  },
  Run: {
    name: 'Run',
    fields: {
      id: 'uuid',
      day: 'date',
      driverSub: 'text',
      driverName: 'text',
      status: 'set',
      plannedKm: 'decimal',
    },
  },
  RunStop: {
    name: 'RunStop',
    fields: {
      id: 'uuid',
      runId: 'uuid',
      seq: 'int',
      kind: 'set',
      surplusId: 'uuid',
      placeName: 'text',
      eta: 'date',
      doneAt: 'date',
    },
  },
};
