/*
 * Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 */
import type { Verdict } from './decision';

export type RulingOutcome = 'approve' | 'reject';

/**
 * One ruling of the commander, who submitted the motion. The three nodes judge; where they cannot agree, the
 * decision is a person's. Rulings are kept in the order they were given and are never replaced, so that a
 * revised one leaves the first on record.
 */
export interface Ruling {
  readonly outcome: RulingOutcome;
  /** Who ruled. Only a person rules, and the submitter is the commander. */
  readonly by: 'commander';
  /** When the ruling was given, as an ISO time. */
  readonly at: string;
  /** A special motion was approved although the three nodes were not of one mind. The rule was broken knowingly. */
  readonly unanimityWaived: boolean;
}

/** A decision, or the record left of it: what a ruling may be written on. */
export type Rulable = {
  readonly status?: 'draft' | 'running' | 'completed' | 'failed';
  readonly verdict: Verdict;
  readonly specialMotion?: boolean;
  readonly rulings?: readonly Ruling[];
};

/** What stands at the end: the last ruling, or else what the three nodes counted. */
export interface SettledOutcome {
  readonly verdict: Verdict;
  /** A person's ruling stands, not the count of the nodes. */
  readonly ruled: boolean;
  /** The ruling that stands let a special motion through without unanimity. */
  readonly unanimityWaived: boolean;
}

/**
 * Only a count that settled as "review" may be ruled. What the nodes approved or rejected is their conclusion
 * and stands; a run that failed is not a count at all.
 */
export function canRule(record: Rulable | null | undefined): boolean {
  return record?.status === 'completed' && record.verdict === 'review';
}

/**
 * The ruling a commander gives now. The time is passed in, so that the same ruling can be written into the
 * page and into the history alike.
 */
export function createRuling(record: Rulable, outcome: RulingOutcome, at: string): Ruling {
  return { outcome, by: 'commander', at, unanimityWaived: outcome === 'approve' && record.specialMotion === true };
}

/** The record with one ruling more. Nothing of the count is touched: not a vote, not the verdict. */
export function appendRuling<T extends Rulable>(record: T, ruling: Ruling): T {
  if (!canRule(record)) return record;
  return { ...record, rulings: [...(record.rulings ?? []), ruling] };
}

/** What stands: the last ruling when there is one, and otherwise the verdict of the nodes. */
export function settledOutcome(record: Rulable | null | undefined): SettledOutcome {
  const rulings = record && canRule(record) ? record.rulings : undefined;
  const last = rulings?.[rulings.length - 1];
  if (!last) return { verdict: record?.verdict ?? 'pending', ruled: false, unanimityWaived: false };
  return {
    verdict: last.outcome === 'approve' ? 'approved' : 'rejected',
    ruled: true,
    unanimityWaived: last.unanimityWaived
  };
}
