import type { WalletItem } from '../../../shared/types';

const HK = 'Asia/Hong_Kong';

/** Where the item is used: the place for a coupon, the reward's source line for a voucher. */
export function itemSource(item: WalletItem): string {
  return item.placeName ?? item.subtitle;
}

/** "Coupon" for a claimed offer, "Voucher" for a redeemed reward. */
export function itemNoun(item: WalletItem): string {
  return item.type === 'coupon' ? 'Coupon' : 'Voucher';
}

/** What the QR on the pass encodes: the staff page with the code filled in (DECISIONS §7). */
export function staffUrl(code: string): string {
  return `${window.location.origin}/staff?code=${encodeURIComponent(code)}`;
}

/** "31 Dec 2026" */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { timeZone: HK, day: 'numeric', month: 'short', year: 'numeric' });
}

/** "31 December 2026" */
export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { timeZone: HK, day: 'numeric', month: 'long', year: 'numeric' });
}

/** "12 Nov 2026, 13:05" */
export function dateTime(iso: string): string {
  const time = new Date(iso).toLocaleTimeString('en-GB', { timeZone: HK, hour: '2-digit', minute: '2-digit', hour12: false });
  return `${shortDate(iso)}, ${time}`;
}

/** "Redeem in store: One dine-in main per coupon. Show…" -> "one dine-in main" (what one coupon covers). */
export function coversNote(terms: string[]): string | null {
  const term = terms.find((t) => t.startsWith('Redeem in store: '));
  const first = term?.slice('Redeem in store: '.length).split('. ')[0]?.replace(/\.$/, '').replace(/ per coupon$/, '');
  return first ? first.charAt(0).toLowerCase() + first.slice(1) : null;
}
