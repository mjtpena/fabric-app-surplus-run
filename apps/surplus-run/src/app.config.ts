/**
 * App configuration. No React imports here: tools/seed-fabric.mjs loads this file in Node.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  { sub: 'demo-admin', name: 'Alex Rivera', email: 'alex@example.com', isAdmin: true, role: 'Coordinator' },
  { sub: 'demo-donor', name: 'Sam Taylor', email: 'sam@example.com', isAdmin: false, role: 'Donor' },
  { sub: 'demo-driver', name: 'Maya Chen', email: 'maya@example.com', isAdmin: false, role: 'Driver' },
];

export const config: AppConfig<Schema> = {
  appId: 'surplus-run',
  title: 'Surplus Run',
  tagline: 'Food donation routing on the lantern map',
  accent: 'lime',
  // Custom 24x24 lantern + route thread glyph
  logoPaths: [
    'M12 3v3',
    'M8 7h8l1.5 9.5a2 2 0 0 1-2 2.5h-7a2 2 0 0 1-2-2.5L8 7Z',
    'M9.5 11.5h5',
    'M12 19v2',
    'M4 17c2-2 4-2 6 0',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Lantern Map', end: true },
    { to: '/post', label: 'Post Surplus' },
    { to: '/matching', label: 'Matching Desk' },
    { to: '/driver', label: "Driver's Lantern" },
    { to: '/charities', label: 'Charity Roster' },
    { to: '/receipts', label: 'Receipts' },
    { to: '/about', label: 'About' },
  ],
};
