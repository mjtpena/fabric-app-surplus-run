import { boolean, date, decimal, entity, role, set, text, uuid } from '@microsoft/rayfin-core';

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
export class Surplus {
  @uuid()
  id!: string;

  @uuid()
  donorSiteId!: string;

  @text({ min: 1, max: 120 })
  ownerSub!: string;

  @text({ min: 2, max: 80 })
  item!: string;

  @set('baked', 'produce', 'dairy', 'prepared', 'packaged')
  category!: 'baked' | 'produce' | 'dairy' | 'prepared' | 'packaged';

  @decimal()
  kg!: number;

  @date()
  readyAt!: Date;

  @date()
  safeUntil!: Date;

  @boolean()
  needsChill!: boolean;

  @boolean()
  allergensLabelled!: boolean;

  @text({ max: 120, optional: true })
  allergens?: string;

  @uuid({ optional: true })
  charityId?: string;

  @set('posted', 'matched', 'picked', 'delivered', 'expired', 'declined')
  status!: 'posted' | 'matched' | 'picked' | 'delivered' | 'expired' | 'declined';
}
