/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: a node can carry its number in its tag, after the MAGI chart of the series.
 */
import type { Agent, Vote } from '../../domain/decision';
import { useTranslation } from 'react-i18next';

export function Readout({ label, value, tone }: { label: string; value: string; tone: string }) {
  return <div className={`readout ${tone}`}><span>{label}</span><strong>{value}</strong></div>;
}

export function PanelTitle({ index, label }: { index: string; label: string }) {
  return <h2 className="panel-title"><span>{index}</span>{label}</h2>;
}

export function Telemetry({ label, value, level }: { label: string; value: string; level: number }) {
  return (
    <div className="telemetry-row">
      <div><span>{label}</span><strong>{value}</strong></div>
      <span className="meter"><i style={{ width: `${level}%` }} /></span>
    </div>
  );
}

export function AgentNode({ agent, vote, position, showTelemetry = true, voteLabel, index }: {
  agent: Agent;
  vote: Vote;
  position: 'top' | 'left' | 'right';
  showTelemetry?: boolean;
  voteLabel?: string;
  /** The number of the node, shown at the head of its tag. */
  index?: string;
}) {
  const { t } = useTranslation();
  return (
    <article className={`agent-node ${position} vote-${vote}`}>
      <div className="agent-tag" title={agent.role}>
        {index ? <b className="agent-index">{index}</b> : null}
        {agent.role}
      </div>
      <strong title={agent.displayName ?? agent.id}>{agent.displayName ?? agent.id}</strong>
      <span className="vote-state">{voteLabel ?? t(`status.${vote === 'approve' ? 'approve' : vote === 'reject' ? 'reject' : vote === 'abstain' ? 'abstain' : 'waiting'}`)}</span>
      {showTelemetry ? <small>{t(`status.${agent.health}`)} / {agent.latencyMs}ms</small> : null}
    </article>
  );
}
