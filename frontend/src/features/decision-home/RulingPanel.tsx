/*
 * Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 */
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { settledOutcome, type Ruling, type Rulable, type RulingOutcome } from '../../domain/ruling';
import { formatHistoryTime } from './history-time';
import { sentencesOnOneLine } from './verdict-copy';
import { useRulingComposer } from './use-ruling-composer';
import './ruling-panel.css';

/** What may be ruled, and what stands on it: a decision, or the record left of one. */
export type RulableRecord = Rulable & { readonly id: string };

/**
 * Where the commander rules on a count that went to review: a sentence of the setting, and the two choices.
 * Once a ruling stands the panel says which, and keeps a small way to rule again. A special motion asks
 * before it is released, and the yes of that question is not where the choice just tapped had been.
 */
export function RulingPanel({ record, onRule }: {
  readonly record: RulableRecord;
  readonly onRule: (outcome: RulingOutcome) => void;
}) {
  const { t, i18n } = useTranslation();
  const outcome = settledOutcome(record);
  const composer = useRulingComposer({
    key: record.id,
    ruled: outcome.ruled,
    waivesUnanimity: record.specialMotion === true,
    onRule
  });
  const actions = useRef<HTMLDivElement>(null);
  const acted = useRef(false);
  const locale = i18n.resolvedLanguage ?? i18n.language;

  // A button that was tapped goes away with its step, so the next one is given the focus.
  useEffect(() => {
    if (!acted.current) return;
    acted.current = false;
    actions.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }, [composer.step, composer.revising]);

  const act = (give: () => void) => () => {
    acted.current = true;
    give();
  };

  let text: string;
  let buttons: ReadonlyArray<{ readonly label: string; readonly kind: 'approve' | 'reject' | 'release' | 'quiet'; readonly give: () => void }>;
  if (composer.step === 'confirm') {
    text = sentencesOnOneLine(locale, t('ruling.confirm1'), t('ruling.confirm2'));
    // "Back" sits where "rule approved" was, so that a second tap on the same spot takes nothing back.
    buttons = [
      { label: t('ruling.back'), kind: 'quiet', give: composer.back },
      { label: t('ruling.confirm'), kind: 'release', give: composer.confirm }
    ];
  } else if (composer.step === 'settled') {
    text = outcome.verdict === 'approved' ? t('ruling.approve') : t('ruling.reject');
    if (outcome.unanimityWaived) text = `${text} · ${t('ruling.waived')}`;
    buttons = [{ label: t('ruling.revise'), kind: 'quiet', give: composer.revise }];
  } else {
    text = sentencesOnOneLine(locale, t('ruling.prompt1'), t('ruling.prompt2'));
    buttons = [
      { label: t('ruling.approve'), kind: 'approve', give: () => composer.pick('approve') },
      { label: t('ruling.reject'), kind: 'reject', give: () => composer.pick('reject') }
    ];
    if (composer.revising) buttons = [...buttons, { label: t('common.cancel'), kind: 'quiet', give: composer.cancel }];
  }
  const tone = composer.step === 'settled' ? (outcome.verdict === 'approved' ? 'approved' : 'rejected') : 'review';

  return (
    <div className="ruling-panel" data-step={composer.step} data-tone={composer.step === 'confirm' ? 'release' : tone}>
      <div className="ruling-panel__copy">
        <span className="ruling-panel__title">{t('ruling.title')}</span>
        {/* Assistive software hears the question and the ruling as they come. */}
        <p className="ruling-panel__text" role="status">{text}</p>
      </div>
      <div className="ruling-panel__actions" ref={actions}>
        {buttons.map((button) => (
          <button
            key={button.label}
            type="button"
            className={`ruling-panel__button ruling-panel__button--${button.kind}`}
            data-outcome={button.kind === 'approve' || button.kind === 'release' ? 'approve' : button.kind === 'reject' ? 'reject' : undefined}
            onClick={act(button.give)}
          >
            {button.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Every ruling given on a record, oldest first. The last one is what stands. */
export function RulingRecordList({ rulings }: { readonly rulings: readonly Ruling[] }) {
  const { t, i18n } = useTranslation();
  if (rulings.length === 0) return null;
  const locale = i18n.resolvedLanguage ?? i18n.language;
  return (
    <section className="ruling-record" aria-labelledby="magi-ruling-record-title">
      <h3 id="magi-ruling-record-title">{t('ruling.record')}</h3>
      <ol>
        {rulings.map((ruling, index) => (
          <li key={`${ruling.at}-${index}`} data-outcome={ruling.outcome} data-current={index === rulings.length - 1 ? 'true' : undefined}>
            <strong>{t(ruling.outcome === 'approve' ? 'ruling.approve' : 'ruling.reject')}</strong>
            {ruling.unanimityWaived ? <em className="ruling-record__waived">{t('ruling.waived')}</em> : null}
            <span>
              {t('ruling.by')}
              {' · '}
              <time dateTime={ruling.at}>{formatHistoryTime(ruling.at, locale)}</time>
            </span>
            {index === rulings.length - 1 ? <i>{t('ruling.current')}</i> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
