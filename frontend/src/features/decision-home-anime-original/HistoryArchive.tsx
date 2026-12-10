/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Modified by DouyuShinyruo in 2026-12: a record shows the rulings given on it, and one still waiting can be ruled from here.
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AGENT_IDS } from '../../domain/decision';
import { isDialogBackdropClick } from '../decision-home/dialog-backdrop';
import { settledLabel, verdictTagged } from '../decision-home/verdict-copy';
import type { DecisionHistoryEntry } from '../decision-home/simulator-types';
import { canRule, settledOutcome, type RulingOutcome } from '../../domain/ruling';
import { RulingPanel, RulingRecordList } from '../decision-home/RulingPanel';

/** What stands on a record: the count of the nodes, or the ruling over it, marked as one. */
function ArchiveVerdict({ entry }: { readonly entry: DecisionHistoryEntry }) {
  const { t } = useTranslation();
  const failed = entry.status === 'failed';
  const outcome = settledOutcome(entry);
  const label = failed
    ? t('history.failed')
    : verdictTagged(settledLabel(t(`verdict.${outcome.verdict}`), outcome.ruled, t('ruling.title')), entry.specialMotion, t('verdict.specialTag'));
  return (
    <>
      <span className={`direct-history__verdict is-${failed ? entry.verdict : outcome.verdict}`} data-ruled={outcome.ruled ? 'true' : undefined}>
        {label}
        {/* The count still waits: the record opens here, and rules here. */}
        {!failed && !outcome.ruled && canRule(entry) ? <i className="direct-history__open">{t('ruling.open')}</i> : null}
      </span>
      {/* A special motion released without unanimity is never shown as an ordinary approval. */}
      {outcome.unanimityWaived ? <span className="direct-history__waived">{t('ruling.waived')}</span> : null}
    </>
  );
}

export function HistoryArchive({ entries, onRule, onClose }: {
  entries: DecisionHistoryEntry[];
  /** Rules on a record of the list, where it still waits or to revise the ruling that stands. */
  onRule: (entry: DecisionHistoryEntry, outcome: RulingOutcome) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const voteLabel = (vote: string) => t(`status.${vote === 'approve' ? 'approve' : vote === 'reject' ? 'reject' : vote === 'abstain' ? 'abstain' : 'waiting'}`);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => { dialog.current?.close(); previous?.focus(); };
  }, []);
  return (
    <dialog className="direct-history" ref={dialog} aria-labelledby="direct-history-title" onCancel={onClose} onClick={(event) => { if (isDialogBackdropClick(event)) onClose(); }}>
      <div className="direct-history__panel">
        <header><div><small>{t('history.localArchive')}</small><h2 id="direct-history-title">{t('history.title')} <span>{String(entries.length).padStart(2, '0')}</span></h2></div><button className="direct-history__close" type="button" onClick={onClose} aria-label={t('history.close')} title={t('history.close')} autoFocus><span aria-hidden="true">×</span></button></header>
        <p className="direct-history__notice">{t('history.recent', { count: Math.min(entries.length, 30) })}</p>
        {entries.length === 0 ? <p className="direct-history__empty">{t('history.noRecords')}</p> : (
          <ol>{entries.map((entry) => <li key={entry.id}>
            <details>
              <summary><time dateTime={entry.completedAt}>{new Date(entry.completedAt).toLocaleString(i18n.language)}</time><strong>{entry.subject}</strong><ArchiveVerdict entry={entry} /></summary>
              <div className="direct-history__detail"><p>{entry.subject}</p><dl>{AGENT_IDS.map((id) => <div key={id}><dt>{entry.agents[id].displayName ?? id}</dt><dd className={`is-${entry.votes[id]}`}>{voteLabel(entry.votes[id])}</dd></div>)}</dl>
                {AGENT_IDS.map((id) => entry.agents[id].response ? <details key={id}><summary>{entry.agents[id].displayName ?? id} / {t('history.response')}</summary><p>{entry.agents[id].response}</p></details> : null)}
                {entry.status !== 'failed' && canRule(entry) ? <RulingPanel record={entry} onRule={(given) => onRule(entry, given)} /> : null}
                <RulingRecordList rulings={entry.rulings ?? []} />
              </div>
            </details>
          </li>)}</ol>
        )}
      </div>
    </dialog>
  );
}
