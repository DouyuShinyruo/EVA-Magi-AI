/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Modified by DouyuShinyruo in 2026-12: a record may carry the rulings the commander gave after the vote.
 */
import type { AgentId, DecisionRequest, Verdict, Vote } from './decision';
import type { AgentPublicMetadata } from './agent-config';
import type { Ruling } from './ruling';
type Scenario = 'standard' | 'reject' | 'review';

export interface AgentHistoryResult extends AgentPublicMetadata {
  agentId: AgentId;
  displayName?: string;
  role: string;
  vote: Vote;
  response: string;
}

export interface DecisionHistoryEntry {
  status?: 'draft' | 'running' | 'completed' | 'failed';
  id: string;
  subject: string;
  scenario: Scenario;
  priority: DecisionRequest['priority'];
  /** The motion needed every node to approve. */
  specialMotion?: boolean;
  createdAt: string;
  completedAt: string;
  verdict: Verdict;
  votes: Record<AgentId, Vote>;
  agents: Record<AgentId, AgentHistoryResult>;
  /** Rulings of the commander, oldest first. Absent on records saved before there were any. */
  rulings?: readonly Ruling[];
}
