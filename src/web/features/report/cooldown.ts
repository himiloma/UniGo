// Wording for the 30-minute report cooldown (DECISIONS §6: one report per user per area per 30 minutes).
import { formatTime } from '../../format';

/** "You can report it again at 10:42 am." */
export function reportAgainText(nextAllowedAt: string): string {
  return `You can report it again at ${formatTime(nextAllowedAt)}.`;
}
