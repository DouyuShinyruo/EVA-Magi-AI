/* Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html */
import type { Verdict } from '../../domain/decision';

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
