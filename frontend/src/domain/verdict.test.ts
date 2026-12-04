/* Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html */
import { describe, expect, it } from 'vitest';
import type { Decision } from './decision';
import { aggregateVerdict } from './verdict';

type Ballot = Decision['votes'][keyof Decision['votes']];
const votes = (melchior: Ballot, balthasar: Ballot, casper: Ballot): Decision['votes'] =>
  ({ 'MELCHIOR-1': melchior, 'BALTHASAR-2': balthasar, 'CASPER-3': casper });

describe('aggregateVerdict', () => {
  it('passes or rejects an ordinary motion by a majority of all three nodes', () => {
    expect(aggregateVerdict(votes('approve', 'approve', 'reject'))).toBe('approved');
    expect(aggregateVerdict(votes('reject', 'reject', 'abstain'))).toBe('rejected');
    expect(aggregateVerdict(votes('approve', 'approve', 'reject'), false)).toBe('approved');
    expect(aggregateVerdict(votes('approve', 'approve', 'abstain'))).toBe('approved');
    expect(aggregateVerdict(votes('approve', 'reject', 'reject'))).toBe('rejected');
  });

  it('sends a motion to review when no side has a majority', () => {
    expect(aggregateVerdict(votes('approve', 'reject', 'abstain'))).toBe('review');
    expect(aggregateVerdict(votes('abstain', 'abstain', 'abstain'))).toBe('review');
    // One vote alone is no majority, whichever side it is on.
    expect(aggregateVerdict(votes('approve', 'abstain', 'abstain'))).toBe('review');
    expect(aggregateVerdict(votes('reject', 'abstain', 'abstain'))).toBe('review');
  });

  it('never authorizes a motion while a vote is missing', () => {
    expect(aggregateVerdict(votes('approve', 'approve', 'pending'))).toBe('review');
    expect(aggregateVerdict(votes('approve', 'approve', 'pending'), true)).toBe('review');
  });

  it('passes a special motion only when every node approves', () => {
    expect(aggregateVerdict(votes('approve', 'approve', 'approve'), true)).toBe('approved');
  });

  it('lets one rejection overrule a special motion that a majority wanted', () => {
    expect(aggregateVerdict(votes('approve', 'approve', 'reject'), true)).toBe('rejected');
    expect(aggregateVerdict(votes('reject', 'approve', 'approve'), true)).toBe('rejected');
  });

  it('leaves a special motion in review when nobody rejects but unanimity is not reached', () => {
    expect(aggregateVerdict(votes('approve', 'approve', 'abstain'), true)).toBe('review');
    expect(aggregateVerdict(votes('abstain', 'abstain', 'abstain'), true)).toBe('review');
  });
});
