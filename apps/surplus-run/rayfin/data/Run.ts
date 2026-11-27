import { date, decimal, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create')
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.driverSub),
})
@role('authenticated', 'delete')
export class Run {
  @uuid()
  id!: string;

  @date()
  day!: Date;

  @text({ max: 120, optional: true })
  driverSub?: string;

  @text({ max: 100, optional: true })
  driverName?: string;

  @set('offered', 'claimed', 'active', 'done')
  status!: 'offered' | 'claimed' | 'active' | 'done';

  @decimal()
  plannedKm!: number;
}
