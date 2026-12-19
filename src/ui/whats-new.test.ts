// "What's new" (1.2): who sees it (every player, once), and the list's data.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { ENTRIES } from '@/guide/entries';
import { RETURNING_KEYS, shownItems, WHATS_NEW, WHATS_NEW_KEY, whatsNewDue, type WhatsNewItem } from './whats-new';

const store = (entries: Record<string, string>) => ({ getItem: (k: string) => entries[k] ?? null });

describe('who sees it', () => {
  test('a first-time player: shown too (after their welcome)', () => {
    expect(whatsNewDue(store({}))).toBe('show');
  });

  test('a returning player (any trace of an earlier visit) who has not seen it: shown', () => {
    for (const k of RETURNING_KEYS) expect(whatsNewDue(store({ [k]: '1' }))).toBe('show');
  });

  test('seen this version: nothing; seen an earlier one: shown again for the new one', () => {
    expect(whatsNewDue(store({ 'lc:welcomed': '1', [WHATS_NEW_KEY]: '1.2' }))).toBe('none');
    // Whoever saw 1.1's card sees 1.2's.
    expect(whatsNewDue(store({ 'lc:welcomed': '1', [WHATS_NEW_KEY]: '1.1' }))).toBe('show');
    expect(whatsNewDue(store({ 'lc:welcomed': '1', [WHATS_NEW_KEY]: '1.2' }), '1.3')).toBe('show');
  });

  test('no storage, or storage that throws: nothing (it could not be remembered)', () => {
    expect(whatsNewDue(null)).toBe('none');
    expect(
      whatsNewDue({
        getItem() {
          throw new Error('denied');
        },
      }),
    ).toBe('none');
  });

  test('the keys are the ones the game writes', () => {
    // src/world/save.ts, src/app/towns.ts, src/app/library.ts, the welcome, the tutorial, the forum, the dots.
    expect(RETURNING_KEYS).toEqual(expect.arrayContaining(['little-city.town.v1', 'lc:welcomed', 'lc:tutorial', 'lc:forum']));
  });
});

describe('the list', () => {
  const ready = WHATS_NEW.filter((i) => i.ready);

  test('1.2: one item, the data center, whose Try it opens its page of the Almanac', () => {
    expect(ready.map((i) => i.id)).toEqual(['data-center']);
    const entries = new Set(ENTRIES.map((e) => e.id));
    for (const item of ready) expect(item.try?.kind === 'almanac' && entries.has(item.try.entry), item.id).toBe(true);
  });

  test('every item on the card has a title, a line, its picture in public/whatsnew and a Try it', () => {
    for (const item of ready) {
      expect(item.title()).not.toBe('');
      expect(item.line?.()).toBeTruthy();
      expect(item.try).toBeDefined();
      expect(fs.existsSync(path.resolve(__dirname, `../../public/whatsnew/${item.picture}.webp`)), item.id).toBe(true);
    }
  });

  test('an item that needs Global Village is left out where there is none', () => {
    const items: WhatsNewItem[] = [
      { id: 'a', ready: true, needsForum: true, title: () => 'A' },
      { id: 'b', ready: true, title: () => 'B' },
      { id: 'c', ready: false, title: () => 'C' },
    ];
    expect(shownItems(items, { forum: true }).map((i) => i.id)).toEqual(['a', 'b']);
    expect(shownItems(items, { forum: false }).map((i) => i.id)).toEqual(['b']);
  });
});
