// Mirror engine: while two devices are paired, whatever the user does on one is replayed on the
// other. Each device runs one engine; both capture and both replay.
//
// Who leads? Whichever device was touched last. `lastLocalAt` is the time of the last real input
// here, `lastRemoteAt` the time we last replayed something from the other device; this device is
// "following" while the remote one is newer. A follower
//   - does not publish navigation or scrolling (they are consequences of what it replays),
//   - does not send writes to the server (api.ts asks awaitOutcome() for the leader's result).
// That, plus the `replaying` flag around dispatched events, is why nothing echoes back.
import { PAIR_HEARTBEAT_MS, PAIR_POLL_MS } from '../../shared/constants';
import type { PairEvent, PairMember, PairTarget } from '../../shared/types';
import { ApiError, api, type WriteCall, type WriteMirror, type WriteOutcome } from '../api';
import { controlFor, describeTarget, findTarget } from './target';

export interface EngineHost {
  member: PairMember;
  /** Cursor to start polling from (-1 = only events from now on). */
  cursor: number;
  navigate(to: string | number, options?: { replace?: boolean }): void;
  refreshLive(): void;
  userId(): string | null;
  /** Session sharing: sign this device in as the other device's user. */
  adopt(): Promise<void>;
  signOut(): Promise<void>;
  /** The room is gone (unpaired on the other device, or expired). */
  onGone(): void;
  onPeerSeen(msAgo: number | null): void;
}

type Of<T extends PairEvent['t']> = Extract<PairEvent, { t: T }>;
type UiEvent = Of<'click'> | Of<'input'> | Of<'key'>;

const FIND_MS = 2000; // how long a replay waits for its element (the page may still be loading)
const FIND_STRICT_MS = 600;
const OUTCOME_WAIT_MS = 8000;
const OUTCOME_KEEP_MS = 20_000;
const SCROLL_EVERY_MS = 100;
const STALE_AFTER_MS = 10_000;
const MIRRORED_KEYS = new Set(['Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);
const TRUSTED_INPUT = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'touchmove'] as const;

const here = () => window.location.pathname + window.location.search;
const now = () => performance.now();
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const historyIndex = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;
const isToggle = (el: Element): el is HTMLInputElement => el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio');
const isField = (el: unknown): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
/** Parts of the page that belong to one device only (the Paired pill, the Pair screen). */
const isPrivate = (el: Element) => el.closest('[data-pair-ignore]') !== null;

/** null = never. */
const msSince = (at: number) => (Number.isFinite(at) ? now() - at : null);

/** When this tab was last really used, on the engine's clock; survives a reload so the leader still leads after one. */
const INPUT_AT_KEY = 'unigo.pair.inputAt';
function restoreLocalInputAt(): number {
  const saved = Number(sessionStorage.getItem(INPUT_AT_KEY));
  return saved > 0 ? now() - (Date.now() - saved) : -Infinity;
}

async function waitUntil(done: () => boolean, ms: number): Promise<boolean> {
  for (const end = now() + ms; !done(); ) {
    if (now() > end) return false;
    await sleep(20);
  }
  return true;
}

/** Index of the published outcome for a call: same body if there is one, else same method + path. */
function matchCall(list: WriteCall[], call: WriteCall): number {
  const samePath = (c: WriteCall) => c.method === call.method && c.path === call.path;
  const exact = list.findIndex((c) => samePath(c) && c.body === call.body);
  return exact >= 0 ? exact : list.findIndex(samePath);
}

/** React tracks input values itself; only the native setter followed by an event makes it notice. */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
}

function scrollRatios(el: Element | null): { x: number; y: number } {
  const box = el ?? document.documentElement;
  const maxX = box.scrollWidth - (el ? el.clientWidth : window.innerWidth);
  const maxY = box.scrollHeight - (el ? el.clientHeight : window.innerHeight);
  const left = el ? el.scrollLeft : window.scrollX;
  const top = el ? el.scrollTop : window.scrollY;
  return { x: maxX > 0 ? left / maxX : 0, y: maxY > 0 ? top / maxY : 0 };
}

function scrollToRatios(el: Element | null, x: number, y: number): void {
  const box = el ?? document.documentElement;
  const left = x * Math.max(0, box.scrollWidth - (el ? el.clientWidth : window.innerWidth));
  const top = y * Math.max(0, box.scrollHeight - (el ? el.clientHeight : window.innerHeight));
  (el ?? window).scrollTo({ left, top, behavior: 'instant' });
}

export class MirrorEngine implements WriteMirror {
  private stopped = false;
  private cursor: number;
  private readonly cleanups: Array<() => void> = [];

  private lastLocalAt = restoreLocalInputAt();
  private lastRemoteAt = -Infinity;
  private replaying = false; // true while we dispatch a replayed event: capture must ignore it
  private lastReplayAt = -Infinity;

  private outbox: PairEvent[] = [];
  private sending = false;
  private inbox: PairEvent[] = [];
  private draining = false;

  private outcomes: Array<{ event: Of<'write'>; at: number }> = [];
  private waiters: Array<{ call: WriteCall; done: (outcome: Promise<WriteOutcome>) => void; timer: ReturnType<typeof setTimeout> }> = [];

  private index = historyIndex();
  private scrollTimer: ReturnType<typeof setTimeout> | null = null;
  private scrolled: Element | null = null; // null = the page itself
  private lastScroll: Of<'scroll'> | null = null;
  private polledAt = Date.now();
  private readonly startedAt = now();
  private peerSignedOutPolls = 0;
  private adopting = false;

  constructor(private readonly host: EngineHost) {
    this.cursor = host.cursor;
  }

  // ── lifecycle ──

  start(): void {
    const listen = (target: EventTarget, type: string, handler: (e: Event) => void) => {
      target.addEventListener(type, handler, { capture: true, passive: true });
      this.cleanups.push(() => target.removeEventListener(type, handler, { capture: true }));
    };
    for (const type of TRUSTED_INPUT) listen(document, type, (e) => e.isTrusted && this.markLocal());
    listen(document, 'click', this.onClick);
    listen(document, 'input', this.onField);
    listen(document, 'change', this.onField);
    listen(document, 'keydown', this.onKey);
    listen(document, 'scroll', this.onScroll);
    listen(window, 'popstate', () => this.onLocalNav('pop'));

    // Navigation is captured at the History API, below the router, so it is seen the moment it happens.
    const { pushState, replaceState } = window.history;
    window.history.pushState = (...args) => {
      pushState.apply(window.history, args);
      this.onLocalNav('push');
    };
    window.history.replaceState = (...args) => {
      const before = here();
      replaceState.apply(window.history, args);
      if (here() !== before) this.onLocalNav('replace');
    };
    this.cleanups.push(() => Object.assign(window.history, { pushState, replaceState }));

    let timer: ReturnType<typeof setTimeout>;
    const beat = () => {
      this.emit({ t: 'hb', path: here(), inputMsAgo: msSince(this.lastLocalAt) });
      timer = setTimeout(beat, PAIR_HEARTBEAT_MS * this.idleFactor());
    };
    this.cleanups.push(() => clearTimeout(timer));
    beat();
    void this.poll();
  }

  stop(): void {
    this.stopped = true;
    for (const cleanup of this.cleanups) cleanup();
    if (this.scrollTimer) clearTimeout(this.scrollTimer);
    for (const waiter of this.waiters.splice(0)) {
      clearTimeout(waiter.timer);
      waiter.done(Promise.reject(new Error('unpaired')));
    }
  }

  /**
   * Nobody has used either device for a while: talk to the server less (a pair left on overnight
   * should not spend the day's request quota). The first tap brings both back to full speed; the
   * follower notices it within one slow poll.
   */
  private idleFactor(): number {
    const idle = now() - Math.max(this.lastLocalAt, this.lastRemoteAt, this.startedAt);
    return idle < 120_000 ? 1 : idle < 600_000 ? 2.5 : 6;
  }

  // ── who leads ──

  isFollowing(): boolean {
    return this.lastRemoteAt > this.lastLocalAt;
  }

  private markLocal(): void {
    if (this.isFollowing()) this.outcomes = []; // results meant for replays that will not happen now
    this.lastLocalAt = now();
    sessionStorage.setItem(INPUT_AT_KEY, String(Date.now()));
  }

  private markRemote(): void {
    this.lastRemoteAt = now();
  }

  // ── capture (this device is being used) ──

  private onClick = (e: Event): void => {
    if (this.replaying || !(e.target instanceof Element) || isPrivate(e.target)) return;
    const el = controlFor(e.target);
    // A checkbox or radio is mirrored by its change event instead: clicking its label produces a
    // second click on the input, and replaying both would toggle it twice.
    if (isToggle(el)) return;
    if (el instanceof HTMLAnchorElement && el.target === '_blank') return; // would open a tab on the other device
    this.markLocal();
    this.emit({ t: 'click', path: here(), target: describeTarget(el) });
  };

  private onField = (e: Event): void => {
    const el = e.target;
    if (this.replaying || !isField(el) || isPrivate(el)) return;
    // Text fields report on every `input`; toggles and selects on `change`.
    const onChange = isToggle(el) || el instanceof HTMLSelectElement;
    if (onChange !== (e.type === 'change')) return;
    this.markLocal();
    this.emit({ t: 'input', path: here(), target: describeTarget(el), value: el.value, checked: isToggle(el) ? el.checked : null });
  };

  private onKey = (e: Event): void => {
    const { key, target } = e as KeyboardEvent;
    if (this.replaying || !MIRRORED_KEYS.has(key) || !(target instanceof Element) || isPrivate(target)) return;
    if (key !== 'Escape' && isField(target)) return; // arrows inside a field only move its caret
    this.markLocal();
    this.emit({ t: 'key', path: here(), key, target: target === document.body ? null : describeTarget(target) });
  };

  private onScroll = (e: Event): void => {
    // Only the leader's scrolling counts: a follower's page also scrolls (we scroll it, the router
    // resets it, content loads), and publishing that would bounce between the two devices.
    if (this.isFollowing()) return;
    const el = e.target instanceof Element ? e.target : null;
    if (el && isPrivate(el)) return;
    this.scrolled = el;
    this.scrollTimer ??= setTimeout(() => {
      this.scrollTimer = null;
      const target = this.scrolled;
      if (this.isFollowing() || (target && !target.isConnected)) return;
      this.emit({ t: 'scroll', path: here(), target: target && describeTarget(target), ...scrollRatios(target) });
    }, SCROLL_EVERY_MS);
  };

  private onLocalNav(kind: Of<'nav'>['kind']): void {
    const delta = historyIndex() - this.index;
    this.index = historyIndex();
    if (!this.isFollowing()) this.emit({ t: 'nav', path: here(), kind, delta });
  }

  // ── writes: sent once (WriteMirror, used by api.ts) ──

  publish(call: WriteCall, outcome: WriteOutcome): void {
    this.emit({ t: 'write', ...call, ...outcome });
    this.host.refreshLive();
  }

  awaitOutcome(call: WriteCall): Promise<WriteOutcome> {
    const i = matchCall(this.outcomes.map((o) => o.event), call);
    if (i >= 0) return this.settle(this.outcomes.splice(i, 1)[0]!.event);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w.timer !== timer);
        reject(new Error('no outcome from the paired device'));
      }, OUTCOME_WAIT_MS);
      this.waiters.push({ call, done: resolve, timer });
    });
  }

  /** The leader's result arrived: hand it to the replayed call waiting for it, or keep it for one about to start. */
  private deliver(event: Of<'write'>): void {
    const i = matchCall(this.waiters.map((w) => w.call), event);
    if (i >= 0) {
      const [waiter] = this.waiters.splice(i, 1);
      clearTimeout(waiter!.timer);
      waiter!.done(this.settle(event));
    } else {
      this.outcomes = this.outcomes.filter((o) => now() - o.at < OUTCOME_KEEP_MS);
      this.outcomes.push({ event, at: now() });
    }
  }

  private async settle(event: Of<'write'>): Promise<WriteOutcome> {
    // A mirrored sign-in must also give this browser the session cookie before the page continues.
    if (event.path === '/api/auth/verify' && event.status === 200) await this.host.adopt().catch(() => undefined);
    return { status: event.status, json: event.json };
  }

  // ── transport ──

  private emit(event: PairEvent): void {
    if (this.stopped) return;
    this.outbox.push(event);
    queueMicrotask(() => void this.flush());
  }

  private async flush(): Promise<void> {
    if (this.sending || this.stopped || this.outbox.length === 0) return;
    this.sending = true;
    const batch = this.outbox.splice(0, 100);
    try {
      await api.pair.send(this.host.member, batch);
    } catch (err) {
      if (this.stopped) return;
      if (err instanceof ApiError && err.code === 'PAIR_GONE') this.host.onGone();
      else if (err instanceof ApiError && err.status === 0) this.outbox.unshift(...batch.filter((e) => e.t !== 'hb')); // offline: try again
      await sleep(300);
    }
    this.sending = false;
    void this.flush();
  }

  private async poll(): Promise<void> {
    while (!this.stopped) {
      let wait = PAIR_POLL_MS * this.idleFactor();
      try {
        // Back from sleep or a long offline spell: do not fast-forward through a stale backlog,
        // start from now and let the heartbeat bring this device to the right route.
        if (Date.now() - this.polledAt > STALE_AFTER_MS) {
          this.cursor = -1;
          this.inbox = [];
        }
        const res = await api.pair.events(this.host.member, this.cursor);
        if (this.stopped) return;
        this.polledAt = Date.now();
        this.cursor = res.cursor;
        this.host.onPeerSeen(res.peerSeenMsAgo);
        this.inbox.push(...res.events);
        void this.drain();
        this.keepSessionShared(res.peerUserId);
      } catch (err) {
        if (this.stopped) return;
        if (err instanceof ApiError && err.code === 'PAIR_GONE') return this.host.onGone();
        wait = 1000; // offline or a server hiccup: keep trying, more slowly
      }
      await sleep(wait);
    }
  }

  /** Safety net for session sharing: a follower ends up as whoever the leader is (or signed out). */
  private keepSessionShared(peerUserId: string | null): void {
    const mine = this.host.userId();
    this.peerSignedOutPolls = peerUserId === null && mine !== null ? this.peerSignedOutPolls + 1 : 0;
    if (!this.isFollowing() || this.adopting) return;
    const fix = peerUserId !== null && peerUserId !== mine ? this.host.adopt()
      : this.peerSignedOutPolls >= 4 ? this.host.signOut() : null; // 4 polls ≈ 1 s: not a passing state
    if (!fix) return;
    this.adopting = true;
    void fix.catch(() => undefined).then(() => {
      this.adopting = false;
    });
  }

  // ── replay (the other device is being used) ──

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    while (this.inbox.length && !this.stopped) {
      try {
        await this.apply(this.inbox.shift()!); // strictly in order
      } catch (err) {
        console.error('pair: replay failed', err);
      }
    }
    this.draining = false;
  }

  private async apply(event: PairEvent): Promise<void> {
    switch (event.t) {
      case 'hb': {
        // Catch-up after a reload or a missed event: follow the device that was used most recently.
        const mine = msSince(this.lastLocalAt);
        const peerLeads = event.inputMsAgo !== null && (mine === null || event.inputMsAgo < mine);
        if (peerLeads && event.path !== here()) {
          this.markRemote();
          this.host.navigate(event.path, { replace: true });
        }
        return;
      }
      case 'nav':
        return this.applyNav(event);
      case 'write':
        this.markRemote();
        this.lastReplayAt = now();
        this.deliver(event);
        this.host.refreshLive();
        return sleep(0); // let the replayed handler continue (and navigate) before the next event
      case 'scroll':
        return this.applyScroll(event);
      default:
        return this.applyUi(event);
    }
  }

  private async applyNav(event: Of<'nav'>): Promise<void> {
    // A click or write we just replayed usually navigates here by itself; give it a moment, so the
    // same step is not pushed onto the history twice.
    const arrived = () => here() === event.path;
    if (now() - this.lastReplayAt < 500) await waitUntil(arrived, 400);
    if (arrived()) return;
    this.markRemote();
    if (event.kind === 'pop' && event.delta !== 0 && historyIndex() + event.delta >= 0) {
      this.host.navigate(event.delta); // Back / Forward, when our history has the same shape
      if (await waitUntil(arrived, 400)) return;
    }
    this.host.navigate(event.path, { replace: event.kind !== 'push' });
  }

  private applyScroll(event: Of<'scroll'>): void {
    const samePage = () => window.location.pathname === event.path.split('?')[0];
    if (!samePage()) return;
    this.markRemote();
    this.lastScroll = event;
    const scroll = () => {
      if (this.lastScroll !== event || !this.isFollowing() || !samePage()) return;
      const el = event.target && findTarget(event.target, false);
      if (event.target && !el) return;
      scrollToRatios(el, event.x, event.y);
    };
    scroll();
    setTimeout(scroll, 300); // once more in case the page was still growing
  }

  private async applyUi(event: UiEvent): Promise<void> {
    this.markRemote();
    // Drift (a missed event, a slow page): first get onto the route where this happened.
    // Typing only needs the same screen: the query string may lag behind (search-as-you-type).
    const there = () => (event.t === 'input' ? window.location.pathname === event.path.split('?')[0] : here() === event.path);
    if (!there() && !(now() - this.lastReplayAt < 500 && (await waitUntil(there, 400)))) {
      this.host.navigate(event.path, { replace: true });
    }
    const el = event.target ? await this.locate(event.target, event.path) : document.body;
    if (!el) return; // could not replay; the next nav event or heartbeat keeps the routes together
    // A <select> can be on screen before its options have loaded; setting its value then does nothing.
    if (event.t === 'input' && el instanceof HTMLSelectElement && el.value !== event.value) {
      await waitUntil(() => this.stopped || [...el.options].some((o) => o.value === event.value), FIND_MS);
    }
    this.markRemote();
    this.lastReplayAt = now();
    this.replaying = true;
    try {
      if (event.t === 'click') {
        if (isField(el) && !isToggle(el)) el.focus({ preventScroll: true });
        (el as HTMLElement).click?.();
        if (!(el instanceof HTMLElement)) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); // SVG shapes
      } else if (event.t === 'key') {
        el.dispatchEvent(new KeyboardEvent('keydown', { key: event.key, bubbles: true, cancelable: true }));
      } else if (isField(el)) {
        if (isToggle(el)) {
          if (event.checked !== null && el.checked !== event.checked) el.click();
        } else if (el.value !== event.value) {
          el.focus({ preventScroll: true });
          setNativeValue(el, event.value);
          el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
        }
      }
    } finally {
      this.replaying = false;
    }
  }

  /** Wait for the element to exist and be usable; give up early once the leader has left the page. */
  private async locate(target: PairTarget, path: string): Promise<Element | null> {
    for (const start = now(); !this.stopped; await sleep(40)) {
      const waited = now() - start;
      const el = findTarget(target, waited < FIND_STRICT_MS);
      if (el && !(el as HTMLButtonElement).disabled) return el;
      if (waited > FIND_MS || this.inbox.some((e) => e.t === 'nav' && e.path !== path)) return null;
    }
    return null;
  }
}
