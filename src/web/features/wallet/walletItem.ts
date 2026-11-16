import type { WalletItem, WalletItemType } from '../../../shared/types';

export const TYPE_LABELS: Record<WalletItemType, string> = {
  coupon: 'Coupon',
  voucher: 'Voucher',
};

/** Where the item is used: the place for a coupon, the reward's source line for a voucher. */
export function itemSource(item: WalletItem): string {
  return item.placeName ?? item.subtitle;
}

/** What the QR on the pass encodes: the staff page with the code filled in (DECISIONS §7). */
export function staffUrl(code: string): string {
  return `${window.location.origin}/staff?code=${encodeURIComponent(code)}`;
}
