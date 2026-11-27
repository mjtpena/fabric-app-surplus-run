import { AppMarker } from './AppMarker.js';
import { Charity } from './Charity.js';
import { DonorSite } from './DonorSite.js';
import { Person } from './Person.js';
import { Run } from './Run.js';
import { RunStop } from './RunStop.js';
import { Surplus } from './Surplus.js';

export type AppSchema = {
  Person: Person;
  AppMarker: AppMarker;
  Charity: Charity;
  DonorSite: DonorSite;
  Surplus: Surplus;
  Run: Run;
  RunStop: RunStop;
};

export const schema = [Person, AppMarker, Charity, DonorSite, Surplus, Run, RunStop];
