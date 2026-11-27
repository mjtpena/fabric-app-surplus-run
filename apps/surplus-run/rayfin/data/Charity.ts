import { boolean, decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create')
@role('authenticated', 'update')
@role('authenticated', 'delete')
export class Charity {
  @uuid()
  id!: string;

  @text({ min: 2, max: 80 })
  name!: string;

  @decimal()
  xKm!: number;

  @decimal()
  yKm!: number;

  @text({ min: 1, max: 120 })
  accepts!: string;

  @boolean()
  hasFridge!: boolean;

  @boolean()
  hasFreezer!: boolean;

  @decimal()
  capacityKg!: number;

  @text({ min: 5, max: 5 })
  opensAt!: string;

  @text({ min: 5, max: 5 })
  closesAt!: string;
}
