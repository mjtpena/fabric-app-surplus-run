import { date, entity, int, role, set, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create')
@role('authenticated', 'update')
@role('authenticated', 'delete')
export class RunStop {
  @uuid()
  id!: string;

  @uuid()
  runId!: string;

  @int()
  seq!: number;

  @set('pickup', 'dropoff')
  kind!: 'pickup' | 'dropoff';

  @uuid()
  surplusId!: string;

  @text({ min: 2, max: 80 })
  placeName!: string;

  @date()
  eta!: Date;

  @date({ optional: true })
  doneAt?: Date;
}
