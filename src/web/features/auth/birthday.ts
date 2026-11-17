// Birthday (day and month) is optional and has no backend field: it lives in this browser only.
const KEY = 'unigo.birthday';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Turn what was typed into the "DD / MM" shape of the field. */
export function formatBirthdayInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2)}` : digits;
}

/** "DD/MM" for a complete, real date; null otherwise. */
export function parseBirthday(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  if (digits.length !== 4) return null;
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2));
  if (month < 1 || month > 12 || day < 1 || day > DAYS_IN_MONTH[month - 1]!) return null;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function saveBirthday(value: string | null): void {
  try {
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
  } catch {
    // storage unavailable: the birthday is simply not kept
  }
}

/** For the Profile row, e.g. "5 December"; null when none was added. */
export function loadBirthdayLabel(): string | null {
  try {
    const stored = parseBirthday(localStorage.getItem(KEY) ?? '');
    if (!stored) return null;
    const [day, month] = stored.split('/').map(Number);
    return `${day} ${MONTHS[month! - 1]}`;
  } catch {
    return null;
  }
}
