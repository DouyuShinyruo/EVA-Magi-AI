/* Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html */
import { describe, expect, it } from 'vitest';
import type { Decision } from './decision';
import { appendRuling, canRule, createRuling, settledOutcome, type Ruling } from './ruling';

type Ballot = Decision['votes'][keyof Decision['votes']];
const votes = (melchior: Ballot, balthasar: Ballot, casper: Ballot): Decision['votes'] =>
  ({ 'MELCHIOR-1': melchior, 'BALTHASAR-2': balthasar, 'CASPER-3': casper });

const SPLIT = votes('approve', 'reject', 'abstain');
const FIRST = '2026-12-09T02:00:00.000Z';
const LATER = '2026-12-09T02:01:00.000Z';

const completed: Decision = {
  id: 'dec-review',
  subject: '是否批准在第三新东京市增设两处紧急避难所',
  priority: 'normal',
  status: 'completed',
  verdict: 'review',
  votes: SPLIT,
  createdAt: '2026-12-09T01:59:58.000Z',
  completedAt: '2026-12-09T02:00:00.000Z'
};

describe('a commander\'s ruling', () => {
  it('cannot be written before a count has settled', () => {
    const draft: Decision = { ...completed, status: 'draft', verdict: 'pending', votes: votes('pending', 'pending', 'pending') };
    const running: Decision = { ...draft, status: 'running', votes: { ...draft.votes, 'MELCHIOR-1': 'approve' } };

    for (const record of [null, undefined, draft, running]) {
      expect(canRule(record)).toBe(false);
    }
    expect(appendRuling(running, createRuling(running, 'approve', FIRST))).toBe(running);
    expect('rulings' in appendRuling(draft, createRuling(draft, 'approve', FIRST))).toBe(false);
  });

  it('leaves what the nodes approved or rejected to them', () => {
    const approved: Decision = { ...completed, verdict: 'approved', votes: votes('approve', 'approve', 'reject') };
    const rejected: Decision = { ...completed, verdict: 'rejected', votes: votes('reject', 'reject', 'abstain') };
    // A special motion that one node rejected is overruled for good.
    const overruled: Decision = { ...rejected, specialMotion: true };

    for (const record of [approved, rejected, overruled]) {
      expect(canRule(record)).toBe(false);
      expect(appendRuling(record, createRuling(record, 'approve', FIRST))).toBe(record);
    }
  });

  it('cannot be written on a run that failed, though its verdict reads review', () => {
    const failed: Decision = { ...completed, status: 'failed', votes: votes('approve', 'approve', 'pending') };

    expect(canRule(failed)).toBe(false);
    expect(appendRuling(failed, createRuling(failed, 'approve', FIRST))).toBe(failed);
  });

  it('is the commander\'s, and leaves the votes and the verdict of the nodes as they were', () => {
    expect(canRule(completed)).toBe(true);
    const ruled = appendRuling(completed, createRuling(completed, 'approve', FIRST));

    expect(ruled.rulings).toEqual([{ outcome: 'approve', by: 'commander', at: FIRST, unanimityWaived: false }]);
    expect(ruled.verdict).toBe('review');
    expect(ruled.votes).toEqual(SPLIT);
    expect(completed.rulings).toBeUndefined();
  });

  it('may reject a special motion like any other, but marks an approval that breaks unanimity', () => {
    const special: Decision = { ...completed, specialMotion: true, votes: votes('approve', 'approve', 'abstain') };
    const rejected = appendRuling(special, createRuling(special, 'reject', FIRST));
    const released = appendRuling(special, createRuling(special, 'approve', LATER));

    expect(rejected.rulings?.[0].unanimityWaived).toBe(false);
    expect(released.rulings?.[0].unanimityWaived).toBe(true);
    // An ordinary motion has no unanimity to break.
    expect(createRuling(completed, 'approve', FIRST).unanimityWaived).toBe(false);
    expect(createRuling({ ...completed, specialMotion: false }, 'approve', FIRST).unanimityWaived).toBe(false);
  });

  it('is revised by adding one, never by replacing the first', () => {
    const first = appendRuling(completed, createRuling(completed, 'approve', FIRST));
    const revised = appendRuling(first, createRuling(first, 'reject', LATER));

    expect(revised.rulings?.map((ruling: Ruling) => [ruling.outcome, ruling.at])).toEqual([['approve', FIRST], ['reject', LATER]]);
    // The earlier record is not changed by the later one.
    expect(first.rulings).toHaveLength(1);
  });

  it('is read from a record saved before there were any', () => {
    const { rulings: _rulings, ...old } = completed;
    const saved = JSON.parse(JSON.stringify(old)) as Decision;

    expect(saved.rulings).toBeUndefined();
    expect(canRule(saved)).toBe(true);
    expect(settledOutcome(saved)).toEqual({ verdict: 'review', ruled: false, unanimityWaived: false });
    expect(settledOutcome(undefined)).toEqual({ verdict: 'pending', ruled: false, unanimityWaived: false });
  });

  it('makes the last one what stands', () => {
    const special: Decision = { ...completed, specialMotion: true };
    const released = appendRuling(special, createRuling(special, 'approve', FIRST));
    expect(settledOutcome(released)).toEqual({ verdict: 'approved', ruled: true, unanimityWaived: true });

    const withdrawn = appendRuling(released, createRuling(released, 'reject', LATER));
    expect(settledOutcome(withdrawn)).toEqual({ verdict: 'rejected', ruled: true, unanimityWaived: false });

    const again = appendRuling(withdrawn, createRuling(withdrawn, 'approve', FIRST));
    expect(settledOutcome(again)).toEqual({ verdict: 'approved', ruled: true, unanimityWaived: true });
  });

  it('is ignored where none could have been given', () => {
    const approved: Decision = { ...completed, verdict: 'approved' };
    const tampered = { ...approved, rulings: [createRuling(completed, 'reject', FIRST)] } as Decision;
    const failed = { ...completed, status: 'failed' as const, rulings: [createRuling(completed, 'approve', FIRST)] };

    expect(settledOutcome(tampered)).toEqual({ verdict: 'approved', ruled: false, unanimityWaived: false });
    expect(settledOutcome(failed)).toEqual({ verdict: 'review', ruled: false, unanimityWaived: false });
    expect(settledOutcome({ ...completed, rulings: [] })).toEqual({ verdict: 'review', ruled: false, unanimityWaived: false });
  });
});
