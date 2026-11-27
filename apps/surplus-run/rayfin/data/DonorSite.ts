import { decimal, entity, role, text, uuid } from '@microsoft/rayfin-core';

@entity()
@role('authenticated', 'read')
@role('authenticated', 'create', {
  policy: (claims, item) => claims.sub.eq(item.ownerSub),
})
@role('authenticated', 'update', {
  policy: (claims, item) => claims.sub.eq(item.ownerSub),
  exclude: ['ownerSub'],
})
@role('authenticated', 'delete', {
  policy: (claims, item) => claims.sub.eq(item.ownerSub),
})
export class DonorSite {
  @uuid()
  id!: string;

  @text({ min: 2, max: 80 })
  name!: string;

  @text({ min: 1, max: 120 })
  ownerSub!: string;

  @decimal()
  xKm!: number;

  @decimal()
  yKm!: number;

  @text({ min: 5, max: 5 })
  pickupFrom!: string;

  @text({ min: 5, max: 5 })
  pickupTo!: string;
}
