/* Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Modified by DouyuShinyruo in 2026-12: an ordinary motion needs a majority of all three nodes; a special motion needs every vote. */
import { AGENT_IDS, type Decision, type Verdict } from './decision';

/** More than half of the nodes: two of the three. */
const MAJORITY = Math.floor(AGENT_IDS.length / 2) + 1;

/**
 * An ordinary motion passes by majority and is rejected by majority. A
 * special motion, such as a self-destruct order, needs every node to approve:
 * one rejection overrules it and an abstention leaves it short of unanimity.
 * An abstention counts for neither side, so one vote alone never carries a
 * motion; anything short of the rule goes to review. A missing vote must
 * never authorize a decision.
 */
export function aggregateVerdict(votes: Decision['votes'], specialMotion = false): Verdict {
  const values = AGENT_IDS.map((id) => votes[id]);
  if (values.includes('pending')) return 'review';
  const approve = values.filter((vote) => vote === 'approve').length;
  const reject = values.filter((vote) => vote === 'reject').length;
  if (specialMotion) {
    if (reject > 0) return 'rejected';
    return approve === AGENT_IDS.length ? 'approved' : 'review';
  }
  if (approve >= MAJORITY) return 'approved';
  if (reject >= MAJORITY) return 'rejected';
  return 'review';
}
