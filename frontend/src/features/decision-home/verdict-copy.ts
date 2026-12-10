/*
 * Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: the copy of a ruling joins this file.
 */
import { AGENT_IDS, type Verdict } from '../../domain/decision';

const SPECIAL_DETAIL_KEY = {
  approved: 'verdict.specialApprovedDetail',
  rejected: 'verdict.specialRejectedDetail',
  review: 'verdict.specialReviewDetail'
} as const;

/** Translation key of the sentence that explains how a verdict came about. */
export function verdictDetailKey(verdict: Verdict, specialMotion = false): string {
  if (verdict === 'pending') return 'verdict.pendingDetail';
  if (!specialMotion) return `verdict.${verdict}Detail`;
  return SPECIAL_DETAIL_KEY[verdict];
}

/** The verdict label of a settled decision, followed by the special-motion tag when due. */
export function verdictTagged(label: string, specialMotion?: boolean, tag = ''): string {
  return specialMotion && tag ? `${label} · ${tag}` : label;
}

/** How a motion is handled: by its priority, or as the special motion it is. */
export function motionClassCopy(priorityCopy: string, specialMotion?: boolean, tag = ''): string {
  return specialMotion && tag ? tag : priorityCopy;
}

/** The verdict word, tagged as a person's ruling when one stands. */
export function settledLabel(label: string, ruled: boolean, rulingTag = ''): string {
  return ruled && rulingTag ? `${label} · ${rulingTag}` : label;
}

/**
 * Two sentences of one thought set on a single line. Where the script has no space between sentences
 * there is none here either.
 */
export function sentencesOnOneLine(locale: string, first: string, second: string): string {
  return /^(zh|ja)\b/i.test(locale.trim()) ? `${first}${second}` : `${first} ${second}`;
}

/** How the three nodes voted, each count with its own word: "1 通过 / 1 否决 / 1 弃权". */
export function voteTally(
  votes: Partial<Record<(typeof AGENT_IDS)[number], unknown>> | undefined,
  approve: string,
  reject: string,
  abstain: string
): string {
  const values = AGENT_IDS.map((agentId) => votes?.[agentId]);
  const count = (vote: unknown) => values.filter((value) => value === vote).length;
  return `${count('approve')} ${approve} / ${count('reject')} ${reject} / ${count('abstain')} ${abstain}`;
}
