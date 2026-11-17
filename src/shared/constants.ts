import type { CrowdLevel, Noise, Role } from './types';

// ── Crowd scale (DECISIONS §5 / §9): always show number + word + colour ──
export const CROWD_LEVELS: readonly CrowdLevel[] = [1, 2, 3, 4, 5];

export const CROWD_LABELS: Record<CrowdLevel, string> = {
  1: 'Empty',
  2: 'Light',
  3: 'Moderate',
  4: 'Busy',
  5: 'Full',
};

/** Fill colours; text on these fills is always the dark ink (#14221E). */
export const CROWD_COLORS: Record<CrowdLevel, string> = {
  1: '#BFE3D0',
  2: '#8FD0AE',
  3: '#F2D675',
  4: '#F0A860',
  5: '#E2705C',
};

export const NOISE_LABELS: Record<Noise, string> = {
  quiet: 'Quiet',
  moderate: 'Moderate',
  loud: 'Loud',
};

export const TYPICAL_LABEL = 'Typical for this time · no recent reports';
export const TYPICAL_START_HOUR = 8; // seeded hourly levels cover 8:00–22:00 HKT
export const TYPICAL_END_HOUR = 22;

// ── Points rules (DECISIONS §6 / §7) ──
export const POINTS_PER_REPORT = 10;
export const DAILY_REPORT_POINTS_CAP = 50;
export const WELCOME_POINTS = 110;
export const COUPON_USE_BONUS = 20;
export const REPORT_COOLDOWN_MINUTES = 30;
export const REWARD_LIMIT_DAYS = 7;
export const VOUCHER_VALID_DAYS = 30;
export const REPORT_NOTE_MAX = 140;
export const DISPLAY_NAME_MAX = 30;

// ── Auth (DECISIONS §4) ──
export const HKU_EMAIL_DOMAINS = ['connect.hku.hk', 'hku.hk'] as const;
export const CODE_TTL_MINUTES = 10;
export const CODE_MAX_ATTEMPTS = 5;
export const SESSION_DAYS = 30;
export const DEMO_STAFF_PIN = '2580';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && EMAIL_RE.test(email);
}

/** The role rule: HKU domains -> 'hku', anything else -> 'guest'. The server is the authority. */
export function roleForEmail(email: string): Role {
  const domain = normaliseEmail(email).split('@')[1] ?? '';
  return (HKU_EMAIL_DOMAINS as readonly string[]).includes(domain) ? 'hku' : 'guest';
}

export const ROLE_LABELS: Record<Role, string> = {
  hku: 'HKU member',
  guest: 'Guest account',
};

// ── Live polling (DECISIONS §1) ──
export const LIVE_POLL_MS = 2500;

// ── Pair devices: phone drives, big screen mirrors ──
export const PAIR_WAIT_SECONDS = 120; // a waiting room accepts the second device for this long
export const PAIR_IDLE_HOURS = 6; // a paired room ends after this long without mirrored actions
export const PAIR_POLL_MS = 250;
export const PAIR_HEARTBEAT_MS = 2000;

// ── Copy shared by several screens ──
export const LOCKED_MESSAGE = 'Verify your HKU email to unlock';
export const DEMO_NOTE = 'Demo data — offers and rewards are illustrative, not real partnerships.';
