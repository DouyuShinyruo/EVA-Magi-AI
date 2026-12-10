/*
 * Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 */
import { useCallback, useState } from 'react';
import type { RulingOutcome } from '../../domain/ruling';

/** Where a ruling stands: the two choices, the question a special motion asks first, or the ruling itself. */
export type RulingStep = 'choose' | 'confirm' | 'settled';

export interface RulingComposer {
  readonly step: RulingStep;
  /** The choices are shown again, to revise the ruling that stands. */
  readonly revising: boolean;
  readonly pick: (outcome: RulingOutcome) => void;
  /** The question was answered yes: the special motion is released. */
  readonly confirm: () => void;
  readonly back: () => void;
  readonly revise: () => void;
  readonly cancel: () => void;
}

/**
 * The steps by which the commander rules on a count that went to review. Approving a special motion asks
 * first, because the three were not of one mind and the rule of unanimity is broken on purpose. Nothing
 * else asks.
 */
export function useRulingComposer({ key, ruled, waivesUnanimity, onRule }: {
  /** The decision or the record in question. Another one starts over. */
  readonly key: string | undefined;
  readonly ruled: boolean;
  readonly waivesUnanimity: boolean;
  readonly onRule: (outcome: RulingOutcome) => void;
}): RulingComposer {
  const [owner, setOwner] = useState(key);
  const [revising, setRevising] = useState(false);
  const [confirming, setConfirming] = useState(false);
  if (owner !== key) {
    setOwner(key);
    setRevising(false);
    setConfirming(false);
  }

  const step: RulingStep = confirming ? 'confirm' : ruled && !revising ? 'settled' : 'choose';
  const pick = useCallback((outcome: RulingOutcome) => {
    if (outcome === 'approve' && waivesUnanimity) setConfirming(true);
    else onRule(outcome);
  }, [onRule, waivesUnanimity]);

  return {
    step,
    revising,
    pick,
    // The question is closed with its answer; the ruling itself arrives in the same breath as the record.
    confirm: () => {
      setConfirming(false);
      onRule('approve');
    },
    back: () => setConfirming(false),
    revise: () => setRevising(true),
    cancel: () => setRevising(false)
  };
}
