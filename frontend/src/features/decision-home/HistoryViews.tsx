/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: a record shows the rulings given on it, and one still waiting can be ruled from here.
 */
import { AGENT_IDS, type DecisionRequest, type Verdict } from '../../domain/decision';
import { useTranslation } from 'react-i18next';
import { historyDetailHref } from './hash-route';
import { settledLabel, verdictTagged } from './verdict-copy';
import type { DecisionHistoryEntry } from './simulator-types';
import { canRule, settledOutcome, type RulingOutcome } from '../../domain/ruling';
import { RulingPanel, RulingRecordList } from './RulingPanel';
import { formatHistoryTime } from './history-time';

function verdictTone(verdict: Verdict) {
  return verdict === 'approved' ? 'approved' : verdict === 'rejected' ? 'rejected' : 'review';
}

/** What stands on a record: the count of the nodes, or the ruling over it, marked as one. */
function HistoryVerdict({ entry }: { readonly entry: DecisionHistoryEntry }) {
  const { t } = useTranslation();
  const failed = entry.status === 'failed';
  const outcome = settledOutcome(entry);
  return (
    <span
      className={`magi-home__history-verdict is-${verdictTone(failed ? entry.verdict : outcome.verdict)}`}
      data-ruled={outcome.ruled ? 'true' : undefined}
    >
      {failed ? t('history.failed') : t(`verdict.${outcome.verdict}`)}
      {outcome.ruled ? (
        <i className="magi-home__history-ruling">
          {t('ruling.title')}
          {/* On a line of its own: in a tag this narrow the mark would be broken inside its words. */}
          {outcome.unanimityWaived ? <span>{t('ruling.waived')}</span> : null}
        </i>
      ) : null}
      {/* The row leads to the record, where the ruling can be given. */}
      {!failed && !outcome.ruled && canRule(entry) ? <i className="magi-home__history-ruling is-open">{t('ruling.open')}</i> : null}
    </span>
  );
}

export function HistoryList({ entries }: { entries: DecisionHistoryEntry[] }) {
  const { t, i18n } = useTranslation();
  const voteLabel = (vote: DecisionHistoryEntry['votes'][typeof AGENT_IDS[number]]) => t(`status.${vote === 'approve' ? 'approve' : vote === 'reject' ? 'reject' : vote === 'abstain' ? 'abstain' : 'waiting'}`);
  return (
    <section className="magi-home__history" aria-labelledby="magi-home-history-title">
      <header className="magi-home__page-heading">
        <div>
          <p>{t('history.archive')}</p>
          <h2 id="magi-home-history-title">{t('history.title')}</h2>
        </div>
        <span>{entries.length.toString().padStart(2, '0')} {t('history.records')}</span>
      </header>

      {entries.length === 0 ? (
        <div className="magi-home__empty-state">
          <strong>{t('history.empty')}</strong>
          <p>{t('history.emptyHelp')}</p>
          <a href="#/">{t('history.start')}</a>
        </div>
      ) : (
        <ol className="magi-home__history-list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <a href={historyDetailHref(entry.id)}>
                <time dateTime={entry.completedAt}>{formatHistoryTime(entry.completedAt, i18n.language)}</time>
                <span className="magi-home__history-subject">{entry.subject}</span>
                <HistoryVerdict entry={entry} />
                <span className="magi-home__history-votes" aria-label={t('history.votes')}>
                  {AGENT_IDS.map((agentId) => {
                    const name = entry.agents[agentId].displayName ?? agentId;
                    return <i key={agentId} title={name} aria-label={`${name}: ${voteLabel(entry.votes[agentId])}`} data-vote={entry.votes[agentId]}>{Array.from(name)[0]} · {voteLabel(entry.votes[agentId])}</i>;
                  })}
                </span>
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function HistoryDetail({ entry, onRule }: {
  entry?: DecisionHistoryEntry;
  /** Rules on this record, where it still waits for a ruling or to revise the one that stands. */
  onRule?: (entry: DecisionHistoryEntry, outcome: RulingOutcome) => void;
 }) {
  const { t, i18n } = useTranslation();
  const priorityCopy: Record<DecisionRequest['priority'], string> = {
    low: t('decision.low'), normal: t('decision.normal'), critical: t('decision.critical')
  };
  const voteLabel = (vote: DecisionHistoryEntry['votes'][typeof AGENT_IDS[number]]) => t(`status.${vote === 'approve' ? 'approve' : vote === 'reject' ? 'reject' : vote === 'abstain' ? 'abstain' : 'waiting'}`);
  const connectionLabel = (connection: string) => connection === 'unknown' ? t('common.unavailable')
    : connection === 'mock' ? t('settings.mock')
      : t('settings.openai');
  if (!entry) {
    return (
      <section className="magi-home__history magi-home__history-detail" aria-labelledby="magi-home-missing-title">
        <div className="magi-home__empty-state">
          <strong id="magi-home-missing-title">{t('history.missing')}</strong>
          <p>{t('history.missingHelp')}</p>
          <a href="#/history">{t('history.backList')}</a>
        </div>
      </section>
    );
  }

  const failed = entry.status === 'failed';
  // What stands: a ruling of the commander where one was given, and otherwise the count of the nodes.
  const outcome = settledOutcome(entry);
  const ruled = !failed && outcome.ruled;

  return (
    <article className="magi-home__history magi-home__history-detail">
      <a className="magi-home__back-link" href="#/history">← {t('history.back')}</a>

      <header className="magi-home__detail-heading">
        <div className="magi-home__detail-subject">
          <span>{t('history.subject')}</span>
          <h2>{entry.subject}</h2>
        </div>
        <div>
          <span>{t('history.final')}</span>
          <strong className={`is-${verdictTone(outcome.verdict)}`} data-ruled={ruled ? 'true' : undefined}>
            {failed
              ? t('history.failed')
              : verdictTagged(settledLabel(t(`verdict.${outcome.verdict}`), ruled, t('ruling.title')), entry.specialMotion, t('verdict.specialTag'))}
          </strong>
          {/* A special motion released without unanimity is never shown as an ordinary approval. */}
          {ruled && outcome.unanimityWaived ? <em className="magi-home__motion-waived">{t('ruling.waived')}</em> : null}
        </div>
        <div>
          <span>{t('history.votes')}</span>
          <strong>{AGENT_IDS.filter((id) => entry.votes[id] === 'approve').length} {t('status.approve')} / {AGENT_IDS.filter((id) => entry.votes[id] === 'reject').length} {t('status.reject')} / {AGENT_IDS.filter((id) => entry.votes[id] === 'abstain').length} {t('status.abstain')}</strong>
        </div>
        <div>
          <span>{t('history.dateTime')}</span>
          <time dateTime={entry.completedAt}>{formatHistoryTime(entry.completedAt, i18n.language)}</time>
        </div>
        <div>
          <span>{t('decision.priority')}</span>
          <strong>{priorityCopy[entry.priority]}</strong>
        </div>
      </header>

      {failed ? null : (
        <>
          {canRule(entry) && onRule ? (
            <div className="magi-home__history-ruling-block">
              <RulingPanel record={entry} onRule={(given) => onRule(entry, given)} />
            </div>
          ) : null}
          <div className="magi-home__history-ruling-block">
            <RulingRecordList rulings={entry.rulings ?? []} />
          </div>
        </>
      )}

      <div className="magi-home__agent-outputs">
        {AGENT_IDS.map((agentId) => {
          const result = entry.agents[agentId];
          return (
            <section key={agentId} className="magi-home__agent-output" aria-labelledby={`history-agent-${agentId}`}>
              <header>
                <div>
                  <h3 id={`history-agent-${agentId}`} data-vote={result.vote}>{result.displayName ?? result.agentId} <span>/ {result.role}</span></h3>
                  <strong>{t('history.vote')}：{voteLabel(result.vote)}</strong>
                </div>
              </header>
              <div className="magi-home__response-copy">
                {result.response.split('\n\n').map((paragraph, index) => <p key={index}>{paragraph}</p>)}
              </div>
              <details className="magi-home__connection-details">
                <summary>{t('settings.connection')} · {connectionLabel(result.connection)}</summary>
                <dl>
                  <div><dt>{t('settings.connection')}</dt><dd>{connectionLabel(result.connection)}</dd></div>
                  <div><dt>{t('settings.model')}</dt><dd>{result.model}</dd></div>
                  <div><dt>BASE URL</dt><dd>{result.baseUrl}</dd></div>
                </dl>
              </details>
            </section>
          );
        })}
      </div>
    </article>
  );
}
