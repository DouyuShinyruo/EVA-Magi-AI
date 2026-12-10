/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: a motion is ordinary or special, and special ones need every vote;
 * where the nodes cannot agree, the commander may rule.
 */
import type { Ruling } from './ruling';

export const AGENT_IDS = ['MELCHIOR-1', 'BALTHASAR-2', 'CASPER-3'] as const;

export type AgentId = (typeof AGENT_IDS)[number];
export type Vote = 'approve' | 'reject' | 'abstain' | 'pending';
export type AgentHealth = 'nominal' | 'degraded' | 'offline';
export type DecisionStatus = 'draft' | 'running' | 'completed' | 'failed';
export type Verdict = 'approved' | 'rejected' | 'review' | 'pending';
export type EventKind = 'created' | 'scan' | 'rule' | 'vote' | 'verdict' | 'failure';
export type ConnectionMode = 'mock' | 'remote';

export interface Agent {
  id: AgentId;
  displayName?: string;
  role: string;
  health: AgentHealth;
  latencyMs: number;
  vote: Vote;
}

export interface SystemStatus {
  systemName: string;
  connection: 'online' | 'degraded' | 'offline';
  source: ConnectionMode;
  protocol: string;
  uptimeSeconds: number;
  updatedAt: string;
  notice?: string;
}

export interface DecisionRequest {
  subject: string;
  priority: 'low' | 'normal' | 'critical';
  /** A special motion needs every node to approve. Omitted: the first node connected to a model judges it before the vote. */
  specialMotion?: boolean;
  /** Legacy request metadata retained for the isolated design testbed. */
  simulationHint?: 'standard' | 'reject' | 'review';
}

/** How the submitter settles the rule of a motion: leave it to the model, or fix it as ordinary or special. */
export type MotionType = 'auto' | 'ordinary' | 'special';

export function specialMotionOf(type: MotionType): boolean | undefined {
  return type === 'auto' ? undefined : type === 'special';
}

export interface AgentResult {
  agentId: AgentId;
  displayName?: string;
  role: string;
  vote: Exclude<Vote, 'pending'>;
  response: string;
  connection: 'mock' | 'openai-compatible' | 'local-compatible';
  baseUrl: string;
  model: string;
  latencyMs: number;
}

export interface Decision {
  id: string;
  subject: string;
  priority: DecisionRequest['priority'];
  /** Fixed before the nodes vote, by the submitter or by the first node connected to a model. */
  specialMotion?: boolean;
  /** Why the model classified the motion as it did. */
  specialMotionReason?: string;
  status: DecisionStatus;
  verdict: Verdict;
  votes: Record<AgentId, Vote>;
  /** Display names captured when execution starts, including failed nodes. */
  agentNames?: Record<AgentId, string>;
  agentRoles?: Record<AgentId, string>;
  createdAt: string;
  completedAt?: string;
  /** 外部 API 接続ノードが返した本文。模擬ノードには存在しない。 */
  responses?: Partial<Record<AgentId, string>>;
  /** Unverified streamed answer previews; never interpreted as a vote or saved to history. */
  partialResponses?: Partial<Record<AgentId, string>>;
  outputs?: Partial<Record<AgentId, AgentResult>>;
  failures?: Partial<Record<AgentId, string>>;
  /** Rulings of the commander, oldest first. Only a count that settled as review carries any. */
  rulings?: readonly Ruling[];
}

export interface DecisionEvent {
  id: string;
  decisionId: string;
  kind: EventKind;
  timestamp: string;
  message: string;
  agentId?: AgentId;
}
