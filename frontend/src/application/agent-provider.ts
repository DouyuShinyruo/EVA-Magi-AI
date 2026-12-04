/* Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Modified by DouyuShinyruo in 2026-12: a provider backed by a model can judge whether a motion needs every vote. */
import type { AgentRuntimeConfig, AgentConnectionMode } from '../domain/agent-config';
import type { DecisionRequest, Vote } from '../domain/decision';

export interface ProviderResult {
  vote: Exclude<Vote, 'pending'>;
  response: string;
}

/** Whether a motion needs every node to approve, as a model judged it. */
export interface MotionJudgement {
  specialMotion: boolean;
  /** A sentence on why, shown next to the verdict. */
  reason: string;
}

export interface AgentProvider {
  validate(config: AgentRuntimeConfig): void;
  invoke(config: AgentRuntimeConfig, request: DecisionRequest, signal: AbortSignal,
    onProgress?: (response: string) => void): Promise<ProviderResult>;
  /** Judges the rule of a motion before any node votes. Only providers backed by a model offer it. */
  judgeMotion?(config: AgentRuntimeConfig, request: DecisionRequest, signal: AbortSignal): Promise<MotionJudgement>;
}

export type AgentProviders = Record<AgentConnectionMode, AgentProvider>;
