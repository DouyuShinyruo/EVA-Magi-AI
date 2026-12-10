/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: the rulings of the commander are stored with their record.
 */
import { describe, expect, it } from 'vitest';
import type { Decision } from '../../domain/decision';
import { appendRuling, createRuling } from '../../domain/ruling';
import { defaultAgents } from '../decision-console/console-config';
import {
  HISTORY_LIMIT,
  HISTORY_STORAGE_KEY,
  loadDecisionHistory,
  prependDecisionHistory,
  saveDecisionHistory,
  type HistoryStorage
} from './history-store';
import { cloneAgentConfigs } from './simulator-config';
import { createDecisionHistoryEntry } from './simulator-responses';

class MemoryStorage implements HistoryStorage {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

function historyEntry(id: string) {
  const decision: Decision = {
    id,
    subject: `判定議題 ${id}`,
    priority: 'normal',
    status: 'completed',
    verdict: 'approved',
    votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'approve', 'CASPER-3': 'reject' },
    createdAt: '2026-08-14T09:00:00.000Z',
    completedAt: '2026-08-14T09:00:02.000Z'
  };
  return createDecisionHistoryEntry(decision, 'standard', defaultAgents, cloneAgentConfigs());
}

describe('decision history storage', () => {
  it('uses a versioned record and caps history at the configured limit', () => {
    const storage = new MemoryStorage();
    const entries = Array.from({ length: HISTORY_LIMIT + 4 }, (_, index) => historyEntry(`decision-${index}`));

    expect(saveDecisionHistory(entries, storage)).toBe(true);
    expect(loadDecisionHistory(storage)).toHaveLength(HISTORY_LIMIT);
    expect(storage.getItem(HISTORY_STORAGE_KEY)).toContain('"version":1');
  });

  it('prepends and de-duplicates a completed decision', () => {
    const first = historyEntry('decision-1');
    const replacement = { ...first, subject: '更新された議題' };
    expect(prependDecisionHistory([first], replacement)).toEqual([replacement]);
  });

  it('returns an empty list when storage data is invalid', () => {
    const storage = new MemoryStorage();
    storage.setItem(HISTORY_STORAGE_KEY, '{broken');
    expect(loadDecisionHistory(storage)).toEqual([]);
  });

  it('rejects entries missing a MAGI personality result', () => {
    const storage = new MemoryStorage();
    const complete = historyEntry('decision-complete');
    const incomplete = {
      ...historyEntry('decision-incomplete'),
      agents: { 'MELCHIOR-1': complete.agents['MELCHIOR-1'] }
    };
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify({ version: 1, entries: [incomplete, complete] }));

    expect(loadDecisionHistory(storage)).toEqual([complete]);
  });

  function reviewEntry(id: string) {
    const decision: Decision = {
      id,
      subject: '是否启动 NERV 总部自毁程序',
      priority: 'critical',
      status: 'completed',
      verdict: 'review',
      votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'abstain', 'CASPER-3': 'reject' },
      createdAt: '2026-12-09T01:59:58.000Z',
      completedAt: '2026-12-09T02:00:00.000Z'
    };
    return createDecisionHistoryEntry(decision, 'standard', defaultAgents, cloneAgentConfigs());
  }

  it('keeps the rulings of a record, in their order, next to the count they left as it was', () => {
    const storage = new MemoryStorage();
    const review = reviewEntry('decision-ruled');
    const first = appendRuling(review, createRuling(review, 'approve', '2026-12-09T02:00:00.000Z'));
    const revised = appendRuling(first, createRuling(first, 'reject', '2026-12-09T02:01:00.000Z'));
    expect(saveDecisionHistory([revised], storage)).toBe(true);

    const [loaded] = loadDecisionHistory(storage);
    expect(loaded.rulings?.map((ruling) => [ruling.outcome, ruling.at, ruling.unanimityWaived])).toEqual([
      ['approve', '2026-12-09T02:00:00.000Z', false],
      ['reject', '2026-12-09T02:01:00.000Z', false]
    ]);
    expect(loaded.verdict).toBe('review');
    expect(loaded.votes['CASPER-3']).toBe('reject');
    // The record stays at version 1: one without rulings reads as it did before.
    expect(storage.getItem(HISTORY_STORAGE_KEY)).toContain('"version":1');
  });

  it('reads a record saved before there were rulings', () => {
    const storage = new MemoryStorage();
    const { rulings: _rulings, ...saved } = reviewEntry('decision-old');
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify({ version: 1, entries: [JSON.parse(JSON.stringify(saved))] }));

    const [loaded] = loadDecisionHistory(storage);
    expect(loaded.id).toBe('decision-old');
    expect(loaded.rulings).toBeUndefined();
    expect(JSON.stringify(loaded)).not.toContain('"rulings"');
  });

  it('rejects a record whose rulings are not rulings', () => {
    const storage = new MemoryStorage();
    const sound = reviewEntry('decision-sound');
    const broken = { ...reviewEntry('decision-broken'), rulings: [{ outcome: 'abstain', by: 'commander', at: 'x', unanimityWaived: false }] };
    const notAList = { ...reviewEntry('decision-list'), rulings: { outcome: 'approve' } };
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify({ version: 1, entries: [broken, notAList, sound] }));

    expect(loadDecisionHistory(storage).map((entry) => entry.id)).toEqual(['decision-sound']);
  });
});
