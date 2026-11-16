// Selector strategy for mirrored UI events: describe an element on one device so the other device
// can find "the same" element in its own DOM. The two DOMs are rendered by the same code from the
// same data, but ids from React's useId, list lengths while loading and portals can differ, so a
// target is described twice: semantically (preferred) and by position (fallback).
import type { PairTarget } from '../../shared/types';

/** Controls a user can mean when they hit an icon or a span inside them. */
const CONTROLS = 'a[href],button,label,input,select,textarea,summary,[role="button"],[role="tab"],[role="option"],[data-testid]';
const TEXT_MAX = 80;

/** The control around whatever was actually hit, or the element itself (a backdrop, an SVG shape). */
export function controlFor(el: Element): Element {
  return el.closest(CONTROLS) ?? el;
}

const quote = (value: string) => `"${value.replace(/["\\]/g, '\\$&')}"`;
const textOf = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

/** The best semantic handle for an element: a CSS selector, or its visible text. */
function semantic(el: Element): Pick<PairTarget, 'by' | 'value'> {
  const tag = el.tagName.toLowerCase();
  const attr = (name: string) => el.getAttribute(name);
  if (attr('data-testid')) return { by: 'testid', value: `[data-testid=${quote(attr('data-testid')!)}]` };
  // React's useId gives ":r3:"-style ids numbered by mount order, which differs between devices.
  if (el.id && !el.id.startsWith(':')) return { by: 'id', value: `#${CSS.escape(el.id)}` };
  if (attr('name')) {
    const toggle = el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox');
    return { by: 'name', value: `${tag}[name=${quote(attr('name')!)}]${toggle ? `[value=${quote(el.value)}]` : ''}` };
  }
  if (tag === 'a' && attr('href')) return { by: 'href', value: `a[href=${quote(attr('href')!)}]` };
  if (attr('aria-label')) return { by: 'label', value: `${tag}[aria-label=${quote(attr('aria-label')!)}]` };
  const text = textOf(el);
  if (el.matches(CONTROLS) && text && text.length <= TEXT_MAX) return { by: 'text', value: text };
  return { by: null, value: '' };
}

function candidates(tag: string, by: PairTarget['by'], value: string): Element[] {
  if (by === null) return [];
  try {
    if (by !== 'text') return [...document.querySelectorAll(value)];
  } catch {
    return []; // a selector this browser cannot parse: fall back to the positional path
  }
  return [...document.querySelectorAll(tag)].filter((el) => textOf(el) === value);
}

/** Position of each ancestor among its parent's element children, from <body> down. */
function chainOf(el: Element): number[] {
  const chain: number[] = [];
  for (let node: Element | null = el; node && node !== document.body; node = node.parentElement) {
    chain.unshift(node.parentElement ? [...node.parentElement.children].indexOf(node) : 0);
  }
  return chain;
}

export function describeTarget(el: Element): PairTarget {
  const tag = el.tagName.toLowerCase();
  const { by, value } = semantic(el);
  const matches = candidates(tag, by, value);
  return { tag, by, value, nth: Math.max(0, matches.indexOf(el)), of: matches.length, chain: chainOf(el) };
}

/**
 * Find a described element here. `strict` accepts only an unambiguous answer (same number of
 * semantic matches as on the other device, or the positional path agreeing with the semantics);
 * callers retry strictly while the page settles, then accept the best guess.
 */
export function findTarget(target: PairTarget, strict: boolean): Element | null {
  const matches = candidates(target.tag, target.by, target.value);
  if (matches.length === target.of && matches[target.nth]) return matches[target.nth]!;

  let byChain: Element | null = document.body;
  for (const index of target.chain) byChain = byChain?.children[index] ?? null;
  if (byChain?.tagName.toLowerCase() !== target.tag) byChain = null;

  if (byChain && (target.by === null || matches.includes(byChain))) return byChain;
  if (strict) return null;
  return matches[target.nth] ?? matches[0] ?? (target.by === null ? null : byChain);
}
