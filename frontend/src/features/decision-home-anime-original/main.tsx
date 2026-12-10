/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: the submitter can fix the rule of a motion, the page tells how it was ruled,
 * and the settled verdict is written where it can be read. Where that verdict is review, the commander rules
 * under it, and every ruling is kept with the record.
 */
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { useTranslation } from 'react-i18next';
import { createRoot } from 'react-dom/client';
import { TerminalMotionInput } from './TerminalMotionInput';
import { specialMotionOf, type AgentId, type Decision, type DecisionRequest, type MotionType } from '../../domain/decision';
import { agentDisplayName, type AgentConfigMap } from '../../domain/agent-config';
import { HistoryArchive } from './HistoryArchive';
import { loadDecisionHistory, prependDecisionHistory, saveDecisionHistory } from '../decision-home/history-store';
import { useDecisionRuntime } from '../decision-home/use-decision-runtime';
import { createDecisionHistoryEntry } from '../decision-home/simulator-responses';
import { MotionTypeSelect } from '../decision-home/MotionTypeSelect';
import { sentencesOnOneLine, verdictDetailKey, verdictTagged } from '../decision-home/verdict-copy';
import type { DecisionService } from '../../services/decision-service';
import {
  appendRuling,
  canRule,
  createRuling,
  settledOutcome,
  type Ruling,
  type RulingOutcome,
  type SettledOutcome,
} from '../../domain/ruling';
import { useRulingComposer, type RulingComposer } from '../decision-home/use-ruling-composer';
import { isTerminalDecision, pollDecisionUntilTerminal } from '../../services/poll-decision';
import { RuntimeSettings } from '../decision-home/RuntimeSettings';
import { NodeOutputDialog } from '../decision-home/NodeOutputDialog';
import { LanguageSelector } from '../../components/LanguageSelector';
import { GitHubIcon } from '../../components/GitHubIcon';
import { HomeModeSwitch } from '../../components/HomeModeSwitch';
import '../../components/magi-select.css';
import { localizeError } from '../../i18n-error';
import {
  ANIME_ORIGINAL_LAYOUT_PRESETS,
  TERMINAL_MODULE_LAYOUT,
  resolveMagiNetworkPosition,
  toSvgTranslate,
  type AnimeOriginalPanelPlacement,
  type AnimeOriginalLayoutMode,
  type AnimeOriginalRulingPlacement,
  type AnimeOriginalVerdictPlacement,
} from './layout';
import type { DecisionHistoryEntry } from '../decision-home/simulator-types';
import { MagiNetwork } from './MagiNetwork';
import './decision-home-anime-original.css';

export type AnimeOriginalPhase = 'compose' | 'transitioning' | 'deliberation' | 'final' | 'error';

interface DecisionHomeAnimeOriginalProps {
  service?: DecisionService;
  onSwitchMode?: () => void;
}

interface MagiTerminalGraphicProps {
  decision: Decision | null;
  configs: AgentConfigMap;
  layoutMode: AnimeOriginalLayoutMode;
  phase: AnimeOriginalPhase;
  subject: string;
  onOpenConfig: (agentId: AgentId) => void;
  /** What stands on the decision: the ruling of the commander where there is one. */
  outcome: SettledOutcome;
  /** The steps of a ruling, while the decision waits for one or may be ruled again. */
  ruling: RulingComposer | null;
}

const DEFAULT_VOTES: Decision['votes'] = {
  'MELCHIOR-1': 'pending',
  'BALTHASAR-2': 'pending',
  'CASPER-3': 'pending',
};
const TRANSITION_DURATION_MS = 520;
const ORIENTATION_QUERY = '(orientation: landscape)';
const WIDE_PORTRAIT_QUERY = '(orientation: portrait) and (min-width: 720px)';


function shortDecisionCode(id?: string) {
  if (!id) return 'WAIT';
  return id.replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase() || 'WAIT';
}

function priorityCode(priority?: DecisionRequest['priority']) {
  return priority === 'critical' ? 'AAA' : priority === 'low' ? 'A' : 'AA';
}

function systemMode(phase: AnimeOriginalPhase) {
  if (phase === 'transitioning') return 'SYNC';
  if (phase === 'deliberation') return 'EXEC';
  if (phase === 'final') return 'HOLD';
  if (phase === 'error') return 'FAULT';
  return 'IDLE';
}

function animeOriginalStatus(
  phase: AnimeOriginalPhase,
  decision: Decision | null,
  outcome: SettledOutcome,
  error: string | null,
  t: ReturnType<typeof useTranslation>['t'],
) {
  if (phase === 'error') return t('original.failedStatus', { message: error ?? t('original.networkError') });
  if (phase === 'transitioning') return t('original.transitioning');
  if (phase === 'deliberation') return t('original.deliberation');
  if (phase === 'final' && decision) {
    // What stands: the ruling where there is one, and otherwise the verdict of the nodes.
    const label = outcome.ruled
      ? t(outcome.verdict === 'approved' ? 'ruling.classicApproved' : 'ruling.classicRejected')
      : t(`verdict.${decision.verdict}`);
    return t('original.final', { verdict: verdictTagged(label, decision.specialMotion, t('verdict.specialTag')) });
  }
  return t('original.awaiting');
}

function subscribeToLayout(callback: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
  const queries = [window.matchMedia(ORIENTATION_QUERY), window.matchMedia(WIDE_PORTRAIT_QUERY)];
  queries.forEach((query) => query.addEventListener('change', callback));
  return () => queries.forEach((query) => query.removeEventListener('change', callback));
}

function currentLayoutMode(): AnimeOriginalLayoutMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'portrait';
  if (window.matchMedia(ORIENTATION_QUERY).matches) return 'landscape';
  return window.matchMedia(WIDE_PORTRAIT_QUERY).matches ? 'portrait-wide' : 'portrait';
}

function useAnimeOriginalLayoutMode(): AnimeOriginalLayoutMode {
  return useSyncExternalStore(subscribeToLayout, currentLayoutMode, () => 'portrait');
}

function waitForTransition(signal: AbortSignal) {
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  const duration = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ? 0
    : TRANSITION_DURATION_MS;
  if (duration === 0) return Promise.resolve();

  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, duration);
    const cancel = () => {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', cancel, { once: true });
  });
}

function TerminalHeader({ placement }: { readonly placement: AnimeOriginalPanelPlacement }) {
  const layout = TERMINAL_MODULE_LAYOUT.header;

  return (
    <g className="terminal-orange terminal-header" transform={toSvgTranslate(placement.origin)}>
      <rect width={placement.width} height={placement.height} rx={layout.radius} />
      <line className="terminal-header__divider" x1={layout.frameInset} y1={layout.dividerOffset} x2={placement.width - layout.frameInset} y2={layout.dividerOffset} />
      <text x={layout.contentInset} y={layout.firstBaseline} textLength="299" lengthAdjust="spacingAndGlyphs" className="header-line header-line--small">DIRECT LINK CONNECTION : MAGI 01</text>
      <text x={layout.contentInset} y={layout.secondBaseline} textLength="133" lengthAdjust="spacingAndGlyphs" className="header-line header-line--access">ACCESS MODE :</text>
      <text x={layout.accessValueOffset} y={layout.secondBaseline} textLength="154" lengthAdjust="spacingAndGlyphs" className="header-line header-line--superuser">SUPERUSER</text>
    </g>
  );
}

function MotionResult({ decision, phase, placement, subject }: Pick<MagiTerminalGraphicProps, 'decision' | 'phase' | 'subject'> & { readonly placement: AnimeOriginalPanelPlacement }) {
  const clipId = useId();
  const resultGlowId = useId();
  const contentRef = useRef<SVGGElement>(null);
  const layout = TERMINAL_MODULE_LAYOUT.motion;
  const contentWidth = placement.width - layout.contentInset * 2;
  const secondRailX = layout.railWidth + layout.railGap;
  const rightRailX = placement.width - layout.railWidth;
  const rightSecondRailX = rightRailX - layout.railWidth - layout.railGap;
  const caption = 'RESULT OF THE DELIBERATION';
  const motion = `MOTION:${subject.trim().replace(/\s+/g, ' ') || '--'}`;
  const verdict = decision?.verdict ?? 'pending';

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const agenda = content.querySelector<SVGTextElement>('.motion-title');
    if (!agenda || typeof agenda.getComputedTextLength !== 'function') return;
    const fit = () => {
      agenda.removeAttribute('textLength');
      agenda.textContent = motion;
      // Keep the film's single, tall agenda line legible. The title and history retain the full input.
      const minimumScale = 0.72;
      if (agenda.getComputedTextLength() > contentWidth / minimumScale) {
        const characters = Array.from(motion);
        let low = 0;
        let high = characters.length;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          agenda.textContent = `${characters.slice(0, middle).join('')}…`;
          if (agenda.getComputedTextLength() <= contentWidth / minimumScale) low = middle;
          else high = middle - 1;
        }
        agenda.textContent = `${characters.slice(0, low).join('')}…`;
      }
      if (agenda.getComputedTextLength() > contentWidth) agenda.setAttribute('textLength', String(contentWidth));
    };
    fit();
    let active = true;
    void document.fonts?.ready.then(() => { if (active) fit(); });
    document.fonts?.addEventListener('loadingdone', fit);
    return () => {
      active = false;
      document.fonts?.removeEventListener('loadingdone', fit);
    };
  }, [motion, contentWidth]);

  return (
    <g className={`motion-result is-${phase === 'error' ? 'error' : verdict}`} transform={toSvgTranslate(placement.origin)}>
      <title>{subject.trim() || 'AWAITING MOTION'}</title>
      <defs>
        <clipPath id={clipId}><rect x={layout.contentInset - 4} width={contentWidth + 8} height={placement.height} /></clipPath>
        <ResultRailGlowFilter id={resultGlowId} />
      </defs>
      <g className="motion-result__rails">
        <rect className="terminal-orange motion-result__rail--outer" width={layout.railWidth} height={layout.railHeight} rx={layout.railRadius} />
        <rect className="terminal-orange motion-result__rail--inner" style={phase === 'final' ? { filter: `url(#${resultGlowId})` } : undefined} x={secondRailX} width={layout.railWidth} height={layout.railHeight} rx={layout.railRadius} />
        <rect className="terminal-orange motion-result__rail--inner" style={phase === 'final' ? { filter: `url(#${resultGlowId})` } : undefined} x={rightSecondRailX} width={layout.railWidth} height={layout.railHeight} rx={layout.railRadius} />
        <rect className="terminal-orange motion-result__rail--outer" x={rightRailX} width={layout.railWidth} height={layout.railHeight} rx={layout.railRadius} />
      </g>
      <g ref={contentRef} clipPath={`url(#${clipId})`}>
        <text x={layout.contentInset} y="33" textLength={contentWidth} lengthAdjust="spacingAndGlyphs" className="terminal-orange motion-copy">{caption}</text>
        <text x={layout.contentInset} y="69" lengthAdjust="spacingAndGlyphs" className="terminal-orange motion-title">{motion}</text>
      </g>
    </g>
  );
}

/**
 * One line that stays inside its room. A line that is too long is set a little smaller first, then squeezed a
 * little: either is easier to read than a cut, which is left for what still does not fit.
 */
function FittedText({ anchor, children, className, width, x, y }: {
  readonly anchor: 'start' | 'middle' | 'end';
  readonly children: string;
  readonly className: string;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}) {
  const ref = useRef<SVGTextElement>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || typeof node.getComputedTextLength !== 'function') return;
    const fit = () => {
      node.removeAttribute('textLength');
      node.style.removeProperty('font-size');
      node.textContent = children;
      const natural = node.getComputedTextLength();
      const base = Number.parseFloat(getComputedStyle(node).fontSize);
      if (natural > width && base > 0) {
        node.style.fontSize = `${Math.max(base * 0.85, (base * width) / natural).toFixed(2)}px`;
      }
      const minimumScale = 0.8;
      if (node.getComputedTextLength() > width / minimumScale) {
        const characters = Array.from(children);
        let low = 0;
        let high = characters.length;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          node.textContent = `${characters.slice(0, middle).join('')}…`;
          if (node.getComputedTextLength() <= width / minimumScale) low = middle;
          else high = middle - 1;
        }
        node.textContent = `${characters.slice(0, low).join('')}…`;
      }
      if (node.getComputedTextLength() > width) node.setAttribute('textLength', String(width));
    };
    fit();
    let active = true;
    void document.fonts?.ready.then(() => { if (active) fit(); });
    document.fonts?.addEventListener('loadingdone', fit);
    return () => {
      active = false;
      document.fonts?.removeEventListener('loadingdone', fit);
    };
  }, [children, width]);

  return (
    <text className={className} lengthAdjust="spacingAndGlyphs" ref={ref} textAnchor={anchor} x={x} y={y}>{children}</text>
  );
}

/**
 * The settled verdict, in the submitter's language. The votes above keep the film's own labels; this line
 * only says what they add up to. A screen reader hears the same words from the live status, so it is hidden here.
 */
function VerdictLine({ decision, outcome, placement }: {
  readonly decision: Decision;
  readonly outcome: SettledOutcome;
  readonly placement: AnimeOriginalVerdictPlacement;
}) {
  const { t } = useTranslation();
  const [x, y] = placement.anchor;
  const label = outcome.ruled
    ? t(outcome.verdict === 'approved' ? 'ruling.classicApproved' : 'ruling.classicRejected')
    : t(`verdict.${decision.verdict}`);
  // What the nodes said stays under a ruling. A special motion released without unanimity keeps its mark here.
  const detail = outcome.ruled
    ? t('ruling.magi', { verdict: verdictTagged(t('verdict.review'), decision.specialMotion, t('verdict.specialTag')) })
      + (outcome.unanimityWaived ? ` · ${t('ruling.waived')}` : '')
    : t(verdictDetailKey(decision.verdict, decision.specialMotion));
  return (
    <g
      aria-hidden="true"
      className={`verdict-line verdict-line--${outcome.ruled ? outcome.verdict : decision.verdict}${outcome.unanimityWaived ? ' is-waived' : ''}`}
      data-verdict={outcome.ruled ? outcome.verdict : decision.verdict}
      data-magi-verdict={decision.verdict}
      data-ruled={outcome.ruled ? 'true' : undefined}
    >
      <FittedText anchor={placement.align} className="verdict-line__label" width={placement.width} x={x} y={y}>
        {label}
      </FittedText>
      <FittedText
        anchor={placement.align}
        className={`verdict-line__detail${outcome.unanimityWaived ? ' is-waived' : ''}`}
        width={placement.width}
        x={x}
        y={y + TERMINAL_MODULE_LAYOUT.verdict.detailLineOffset}
      >
        {detail}
      </FittedText>
    </g>
  );
}

const RULING_CHAMFER = 12;
/** However small the picture is drawn on a screen, a button answers a finger over this many of its units. */
const RULING_TOUCH_UNITS = 96;

/** The outline of a button of the terminal: the corner at the top left and the one at the bottom right are cut. */
function rulingFramePoints(x: number, y: number, width: number, height: number) {
  const cut = RULING_CHAMFER;
  return [
    [x + cut, y], [x + width, y], [x + width, y + height - cut],
    [x + width - cut, y + height], [x, y + height], [x, y + cut],
  ].map(([px, py]) => `${px},${py}`).join(' ');
}

/** Enter and the space bar press a control of the picture as a click would. */
function pressAsClick(event: KeyboardEvent<SVGGElement>, give: () => void) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  give();
}

/** A button of the terminal, drawn in the picture. */
function RulingButton({ buttonRef, height, label, tone, width, x, y, onPick }: {
  readonly buttonRef?: Ref<SVGGElement>;
  readonly height: number;
  readonly label: string;
  /** 'release' is the yes of the question that breaks unanimity; 'quiet' is a small way in or out. */
  readonly tone: 'approve' | 'reject' | 'release' | 'quiet';
  readonly width: number;
  readonly x: number;
  readonly y: number;
  readonly onPick: () => void;
}) {
  // The frame may be a thin line on a phone. This sheet under it is what answers a finger, and it is kept
  // as tall as a finger needs, whichever way the picture is drawn.
  const pad = Math.max(18, (RULING_TOUCH_UNITS - height) / 2);
  return (
    <g
      ref={buttonRef}
      aria-label={label}
      className={`ruling-block__button is-${tone}`}
      role="button"
      tabIndex={0}
      onClick={onPick}
      onKeyDown={(event) => pressAsClick(event, onPick)}
    >
      <polyline className="ruling-block__button-frame" points={rulingFramePoints(x, y, width, height)} />
      <FittedText anchor="middle" className="ruling-block__button-label" width={width - 16} x={x + width / 2} y={y + height / 2 + 9}>
        {label}
      </FittedText>
      <rect aria-hidden="true" className="ruling-block__button-hit" x={x - 5} y={y - pad} width={width + 10} height={height + pad * 2} />
    </g>
  );
}

/**
 * Where the commander rules on a verdict of review, set like the verdict: a sentence, then the two choices.
 * A special motion asks before it is released. The yes of that question is not where the choice just tapped
 * had been, so that a second tap on the same spot takes nothing back.
 */
function RulingBlock({ placement, outcome, composer }: {
  readonly placement: AnimeOriginalRulingPlacement;
  readonly outcome: SettledOutcome;
  readonly composer: RulingComposer;
}) {
  const { t, i18n } = useTranslation();
  const layout = TERMINAL_MODULE_LAYOUT.ruling;
  const [left, top] = placement.origin;
  const innerLeft = left + layout.inset;
  const innerRight = left + placement.width - layout.inset;
  const firstButton = useRef<SVGGElement>(null);
  const acted = useRef(false);
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const step = composer.step;
  const sentence = (first: string, second: string) => (placement.captionLines === 1
    ? [sentencesOnOneLine(locale, first, second)]
    : [first, second]);

  // A button that was tapped goes away with its step, so the next one is given the focus.
  useEffect(() => {
    if (!acted.current) return;
    acted.current = false;
    const node = firstButton.current;
    if (node && typeof node.focus === 'function') node.focus();
  }, [step, composer.revising]);

  const act = (give: () => void) => () => {
    acted.current = true;
    give();
  };

  let lines: readonly string[];
  if (step === 'confirm') {
    lines = sentence(t('ruling.confirm1'), t('ruling.confirm2'));
  } else if (step === 'settled') {
    lines = [t(outcome.verdict === 'approved' ? 'ruling.approve' : 'ruling.reject')];
  } else {
    lines = sentence(t('ruling.prompt1'), t('ruling.prompt2'));
  }

  const firstBaseline = top + layout.firstBaseline;
  const buttonsTop = firstBaseline + (lines.length - 1) * layout.lineGap + layout.buttonOffset;
  const height = placement.buttonHeight;
  // The choices are shown again to revise the ruling that stands. Where the block is wide, the way back to
  // that ruling is a third button beside them; in the narrow column it takes a short row under them.
  const revising = step === 'choose' && composer.revising;
  const sideBySide = placement.align === 'middle';
  const columns = revising && sideBySide ? 3 : 2;
  const buttonWidth = (innerRight - innerLeft - layout.buttonGap * (columns - 1)) / columns;
  const columnX = (index: number) => innerLeft + index * (buttonWidth + layout.buttonGap);
  const lineX = sideBySide ? left + placement.width / 2 : innerLeft;
  const tone = step === 'confirm' ? 'release' : step === 'settled' ? outcome.verdict : 'review';

  return (
    <g className={`ruling-block is-${step}`} data-step={step} data-tone={tone}>
      {lines.map((line, index) => (
        <FittedText
          key={index}
          anchor={placement.align}
          className={`ruling-block__line${step === 'settled' ? ' ruling-block__line--outcome' : ''}`}
          width={innerRight - innerLeft}
          x={lineX}
          y={firstBaseline + index * layout.lineGap}
        >
          {line}
        </FittedText>
      ))}
      {step === 'confirm' ? (
        <>
          <RulingButton buttonRef={firstButton} height={height} label={t('ruling.back')} tone="quiet" width={buttonWidth} x={columnX(0)} y={buttonsTop} onPick={act(composer.back)} />
          <RulingButton height={height} label={t('ruling.confirm')} tone="release" width={buttonWidth} x={columnX(1)} y={buttonsTop} onPick={act(composer.confirm)} />
        </>
      ) : step === 'settled' ? (
        <RulingButton
          buttonRef={firstButton}
          height={sideBySide ? height : height * 0.72}
          label={t('ruling.revise')}
          tone="quiet"
          width={sideBySide ? buttonWidth : buttonWidth * 0.62}
          x={sideBySide ? lineX - buttonWidth / 2 : innerLeft}
          y={buttonsTop}
          onPick={act(composer.revise)}
        />
      ) : (
        <>
          <RulingButton buttonRef={firstButton} height={height} label={t('ruling.approve')} tone="approve" width={buttonWidth} x={columnX(0)} y={buttonsTop} onPick={act(() => composer.pick('approve'))} />
          <RulingButton height={height} label={t('ruling.reject')} tone="reject" width={buttonWidth} x={columnX(1)} y={buttonsTop} onPick={act(() => composer.pick('reject'))} />
          {revising && sideBySide ? (
            <RulingButton height={height} label={t('ruling.cancel')} tone="quiet" width={buttonWidth} x={columnX(2)} y={buttonsTop} onPick={act(composer.cancel)} />
          ) : revising ? (
            <RulingButton height={40} label={t('ruling.cancel')} tone="quiet" width={layout.wayOutWidth} x={innerRight - layout.wayOutWidth} y={buttonsTop + height + 8} onPick={act(composer.cancel)} />
          ) : null}
        </>
      )}
    </g>
  );
}

function SystemData({ decision, phase, placement, subject }: Pick<MagiTerminalGraphicProps, 'decision' | 'phase' | 'subject'> & { readonly placement: AnimeOriginalPanelPlacement }) {
  const layout = TERMINAL_MODULE_LAYOUT.systemData;
  const lines = [
    `CODE : ${shortDecisionCode(decision?.id)}`,
    'FILE :',
    'MAGI.SYS',
    'PAYLOAD :',
    `${String(Array.from(subject).length).padStart(3, '0')} CH`,
    'EX_MODE :',
    systemMode(phase),
    'PRIORITY :',
    priorityCode(decision?.priority),
    // The votes alone do not tell that this motion needed every one of them.
    ...(decision?.specialMotion ? ['RULE :', 'UNANIMOUS'] : []),
  ];

  return (
    <g className="terminal-orange system-data" transform={toSvgTranslate(placement.origin)}>
      {lines.map((line, index) => <text key={`${index}-${line}`} y={index * layout.lineHeight}>{line}</text>)}
    </g>
  );
}

function ConnectionData({ decision, phase, placement }: Pick<MagiTerminalGraphicProps, 'decision' | 'phase'> & { readonly placement: AnimeOriginalPanelPlacement }) {
  const physicalStatus = phase === 'error'
    ? 'L401 - LINK FAULT'
    : phase === 'transitioning'
      ? 'L401 - CONNECTING'
      : phase === 'deliberation'
        ? 'L401 - STREAM ACTIVE'
        : phase === 'final'
          ? 'L401 - RESULT LOCKED'
          : 'L401 - BASIC READY';
  const lines: readonly {
    readonly text: string;
    readonly baseline: number;
    readonly small?: boolean;
    readonly fit?: boolean;
  }[] = [
    { text: 'Layer 3:', baseline: 0 },
    { text: 'Connection Control:', baseline: 26, small: true },
    { text: systemMode(phase), baseline: 52 },
    { text: 'Layer 2:', baseline: 89 },
    { text: 'Data Link:', baseline: 115 },
    { text: decision ? `DL-${shortDecisionCode(decision.id)}` : 'NO CARRIER', baseline: 141 },
    { text: 'Layer 1:', baseline: 178 },
    { text: 'Physical Interface:', baseline: 204, small: true },
    { text: physicalStatus, baseline: 230, small: true, fit: true },
  ];
  const fittedTextLength = placement.width - 8;

  return (
    <g className="terminal-orange connection-data" transform={toSvgTranslate(placement.origin)}>
      {lines.map((line, index) => (
        <text
          key={`${index}-${line.text}`}
          y={line.baseline}
          className={line.small ? 'connection-data__small' : undefined}
          textLength={line.fit ? fittedTextLength : undefined}
          lengthAdjust={line.fit ? 'spacingAndGlyphs' : undefined}
        >
          {line.text}
        </text>
      ))}
    </g>
  );
}

function TerminalCalibration({ height, side, width }: { height: number; side: 'left' | 'right'; width: number }) {
  const ticks = Array.from({ length: 12 }, (_, index) => 72 + (index * (height - 144)) / 11);
  const isLeft = side === 'left';
  const cornerPath = isLeft
    ? `M14 52V14H52 M14 ${height - 52}V${height - 14}H52`
    : `M${width - 52} 14H${width - 14}V52 M${width - 52} ${height - 14}H${width - 14}V${height - 52}`;

  return (
    <g className="terminal-calibration" data-calibration-side={side}>
      <path d={cornerPath} />
      {ticks.map((tick, index) => (
        <line
          className={index % 3 === 0 ? 'is-major' : undefined}
          key={tick}
          x1={isLeft ? 10 : width - 10}
          y1={tick}
          x2={isLeft ? (index % 3 === 0 ? 34 : 24) : width - (index % 3 === 0 ? 34 : 24)}
          y2={tick}
        />
      ))}
    </g>
  );
}

function OrangeGlowFilter({ id }: { readonly id: string }) {
  return (
    <filter id={id} x="-60%" y="-60%" width="220%" height="220%" colorInterpolationFilters="sRGB">
      <feFlood floodColor="#ff4518" floodOpacity="0.94" result="orange-color" />
      <feComposite in="orange-color" in2="SourceAlpha" operator="in" result="orange-source" />
      <feFlood floodColor="#ffad61" floodOpacity="0.18" result="orange-core-color" />
      <feComposite in="orange-core-color" in2="SourceAlpha" operator="in" result="orange-hot-core" />
      <feGaussianBlur in="orange-source" stdDeviation="1.4" result="orange-near" />
      <feGaussianBlur in="orange-source" stdDeviation="4.8" result="orange-mid" />
      <feGaussianBlur in="orange-source" stdDeviation="9" result="orange-far" />
      <feComponentTransfer in="orange-near" result="orange-near-hot"><feFuncA type="linear" slope="1.55" /></feComponentTransfer>
      <feComponentTransfer in="orange-mid" result="orange-mid-soft"><feFuncA type="linear" slope="0.85" /></feComponentTransfer>
      <feComponentTransfer in="orange-far" result="orange-far-soft"><feFuncA type="linear" slope="0.42" /></feComponentTransfer>
      <feMerge><feMergeNode in="orange-far-soft" /><feMergeNode in="orange-mid-soft" /><feMergeNode in="orange-near-hot" /><feMergeNode in="orange-hot-core" /><feMergeNode in="SourceGraphic" /></feMerge>
    </filter>
  );
}

function ResultRailGlowFilter({ id }: { readonly id: string }) {
  // Blur the rail's own color so a green/yellow result never inherits the orange halo.
  return (
    <filter id={id} x="-60%" y="-60%" width="220%" height="220%" colorInterpolationFilters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation="1.4" result="near" />
      <feGaussianBlur in="SourceGraphic" stdDeviation="4.8" result="mid" />
      <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="far" />
      <feComponentTransfer in="near" result="near-hot"><feFuncA type="linear" slope="1.55" /></feComponentTransfer>
      <feComponentTransfer in="mid" result="mid-soft"><feFuncA type="linear" slope="0.85" /></feComponentTransfer>
      <feComponentTransfer in="far" result="far-soft"><feFuncA type="linear" slope="0.42" /></feComponentTransfer>
      <feMerge><feMergeNode in="far-soft" /><feMergeNode in="mid-soft" /><feMergeNode in="near-hot" /><feMergeNode in="SourceGraphic" /></feMerge>
    </filter>
  );
}

function NetworkGlowFilters() {
  // Flat polylines (e.g. BALTHASAR's horizontal shared edge) have a zero-height
  // bounding box, which collapses an objectBoundingBox filter region to nothing
  // and clips the whole stroke away. Pin the region in user units instead; it
  // must cover both layout viewBoxes (720x1040 portrait, 1440x720 landscape).
  return (
    <>
      <filter id="green-glow" filterUnits="userSpaceOnUse" x="-200" y="-250" width="2000" height="1600"><feGaussianBlur stdDeviation="1.7" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      <filter id="red-glow" filterUnits="userSpaceOnUse" x="-200" y="-250" width="2000" height="1600"><feGaussianBlur stdDeviation="2.1" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      <filter id="amber-glow" filterUnits="userSpaceOnUse" x="-200" y="-250" width="2000" height="1600"><feGaussianBlur stdDeviation="1.8" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
    </>
  );
}

function MagiTerminalGraphic(props: MagiTerminalGraphicProps) {
  const { t } = useTranslation();
  const preset = ANIME_ORIGINAL_LAYOUT_PRESETS[props.layoutMode];
  const isRunning = props.phase === 'transitioning' || props.phase === 'deliberation';
  const networkState = isRunning || props.phase === 'final' ? 'active' : 'compose';
  const networkTransform = resolveMagiNetworkPosition(preset.network, networkState);
  const accessibleSubject = props.subject.trim() || t('original.awaiting');
  const viewBox = `0 0 ${preset.viewBox.width} ${preset.viewBox.height}`;

  return (
    <div className="terminal-graphic" data-layout={props.layoutMode}>
      <svg aria-hidden="true" className="terminal-calibration-layer terminal-calibration-layer--left" viewBox={viewBox} preserveAspectRatio={preset.information.leftCalibrationPreserveAspectRatio}>
        <TerminalCalibration height={preset.viewBox.height} side="left" width={preset.viewBox.width} />
      </svg>
      <svg aria-hidden="true" className="terminal-calibration-layer terminal-calibration-layer--right" viewBox={viewBox} preserveAspectRatio={preset.information.rightCalibrationPreserveAspectRatio}>
        <TerminalCalibration height={preset.viewBox.height} side="right" width={preset.viewBox.width} />
      </svg>
      <svg aria-hidden="true" className="terminal-information-layer" viewBox={viewBox} preserveAspectRatio={preset.information.preserveAspectRatio}>
        <defs><OrangeGlowFilter id="orange-glow" /></defs>
        <g className="terminal-chrome">
          <TerminalHeader placement={preset.information.header} />
          <SystemData decision={props.decision} phase={props.phase} placement={preset.information.systemData} subject={props.subject} />
        </g>
        <MotionResult decision={props.decision} phase={props.phase} placement={preset.information.motion} subject={props.subject} />
      </svg>
      <svg aria-hidden="true" className="terminal-connection-layer" viewBox={viewBox} preserveAspectRatio={preset.information.connectionPreserveAspectRatio}>
        <defs><OrangeGlowFilter id="orange-glow-connection" /></defs>
        <g className="terminal-chrome">
          <ConnectionData decision={props.decision} phase={props.phase} placement={preset.information.connectionData} />
        </g>
      </svg>
      <svg className="terminal-network-layer" viewBox={viewBox} preserveAspectRatio="xMidYMid meet" role="group" aria-label={`${t('original.terminal')}. ${t('history.subject')}: ${accessibleSubject}`}>
        <defs><NetworkGlowFilters /></defs>
        <MagiNetwork
          disabled={false}
          output={isRunning || props.phase === 'final'}
          onOpenConfig={props.onOpenConfig}
          scanning={isRunning}
          state={networkState}
          transform={networkTransform}
          votes={props.decision?.votes ?? DEFAULT_VOTES}
          names={Object.fromEntries(Object.entries(props.configs).map(([id, config]) => {
            const name = props.decision?.agentNames?.[config.agentId] ?? props.decision?.outputs?.[config.agentId]?.displayName ?? agentDisplayName(config, config.agentId);
            return [id, name === id ? undefined : name];
          }))}
        />
        {props.phase === 'final' && props.decision && props.decision.verdict !== 'pending'
          ? <VerdictLine decision={props.decision} outcome={props.outcome} placement={preset.verdict} />
          : null}
        {props.ruling && props.decision
          ? <RulingBlock placement={preset.ruling} outcome={props.outcome} composer={props.ruling} />
          : null}
      </svg>
    </div>
  );
}

function MotionComposer({ collapsed, completed, error, isExecuting, motionType, subject, toolbar, onChange, onMotionTypeChange, onNewMotion, onSubmit }: {
  collapsed: boolean;
  completed: boolean;
  error: string | null;
  isExecuting: boolean;
  motionType: MotionType;
  subject: string;
  toolbar: ReactNode;
  onChange: (value: string) => void;
  onMotionTypeChange: (value: MotionType) => void;
  onNewMotion: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className={`motion-composer${collapsed ? ' is-collapsed' : ''}`}>
      <div className="motion-composer__header">
        {completed
          ? <button className="direct-link-new-motion" type="button" onClick={onNewMotion}>{t('original.newMotion')}</button>
          : <h2 className="motion-composer__heading">{t('original.newMotion')}</h2>}
        {/* Beside the toolbar on wide screens; below the input on narrow ones, where the toolbar takes the row. */}
        <div className="motion-composer__type is-header">
          <MotionTypeSelect value={motionType} onChange={onMotionTypeChange} disabled={isExecuting} />
        </div>
        {toolbar}
      </div>
      {!collapsed ? (
        <form className="motion-composer__form" onSubmit={onSubmit}>
          <fieldset disabled={isExecuting}>
            <legend className="motion-composer__legend">{t('original.newMotion')}</legend>
            <label htmlFor="direct-link-motion">{t('original.agenda')}</label>
            {error ? <p className="motion-composer__error" role="alert">{error}</p> : null}
            <div className="motion-composer__controls">
              <div className="motion-composer__input">
                <span aria-hidden="true">&gt;</span>
                <TerminalMotionInput value={subject} onChange={onChange} placeholder={t('decision.agendaPlaceholder')} />
                <small>{subject.length} / 240</small>
              </div>
              <div className="motion-composer__type is-field">
                <MotionTypeSelect value={motionType} onChange={onMotionTypeChange} disabled={isExecuting} />
              </div>
              <button type="submit">{t('original.execute')}</button>
            </div>
          </fieldset>
        </form>
      ) : null}
    </div>
  );
}

function DirectControlIcon({ name }: { name: 'history' | 'settings' | 'book' }) {
  const paths = {
    history: <><path d="M3 4v5h5" /><path d="M3.7 8a9 9 0 1 1-.4 7" /><path d="M12 7v5l3 2" /></>,
    settings: <><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="9" cy="6" r="2" fill="currentColor" stroke="none" /><circle cx="16" cy="12" r="2" fill="currentColor" stroke="none" /><circle cx="11" cy="18" r="2" fill="currentColor" stroke="none" /></>,
    book: <><path d="M12 5c-2-1.5-5-2-9-1v15c4-1 7-.5 9 1.5 2-2 5-2.5 9-1.5V4c-4-1-7-.5-9 1Z" /><path d="M12 5v15.5" /></>,
  };
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function DecisionHomeAnimeOriginal({ service: suppliedService, onSwitchMode }: DecisionHomeAnimeOriginalProps = {}) {
  const { t } = useTranslation();
  const layoutMode = useAnimeOriginalLayoutMode();
  const [phase, setPhase] = useState<AnimeOriginalPhase>('compose');
  const [subject, setSubject] = useState('');
  const [decision, setDecision] = useState<Decision | null>(null);
  const [motionType, setMotionType] = useState<MotionType>('auto');
  const [error, setError] = useState<string | null>(null);
  const runtime = useDecisionRuntime();
  const { configs, service: runtimeService, storageWarning } = runtime;
  const service = suppliedService ?? runtimeService;
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId | null>(null);
  const [outputAgentId, setOutputAgentId] = useState<AgentId | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [history, setHistory] = useState(loadDecisionHistory);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [archiveWarning, setArchiveWarning] = useState(false);
  const activeController = useRef<AbortController | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      activeController.current?.abort();
      activeController.current = null;
    };
  }, []);

  // What stands on the decision shown. The history is the one place a ruling is kept, so it is read from there.
  const shownRecord = decision ? history.find((entry) => entry.id === decision.id) ?? decision : null;
  const outcome = settledOutcome(shownRecord);
  const composer = useRulingComposer({
    key: decision?.id,
    ruled: outcome.ruled,
    waivesUnanimity: decision?.specialMotion === true,
    onRule: (given) => {
      if (decision) writeRuling(decision.id, createRuling(decision, given, new Date().toISOString()), decision);
    }
  });

  function ruleRecord(entry: DecisionHistoryEntry, given: RulingOutcome) {
    writeRuling(entry.id, createRuling(entry, given, new Date().toISOString()), entry);
  }

  /** One ruling goes into the history, and stays there with every one given before it. */
  function writeRuling(id: string, ruling: Ruling, source: Decision | DecisionHistoryEntry) {
    setHistory((current) => {
      // As for a new record, a ruling is written over what the other page may have saved in the meantime.
      const base = archiveWarning ? current : loadDecisionHistory();
      const next = base.some((entry) => entry.id === id)
        ? base.map((entry) => (entry.id === id ? appendRuling(entry, ruling) : entry))
        // The record fell out of the list: it is put back, with its ruling.
        : prependDecisionHistory(base, appendRuling('agents' in source ? source : createDecisionHistoryEntry(source, 'standard', [], configs), ruling));
      setArchiveWarning(!saveDecisionHistory(next));
      return next;
    });
  }

  function resetMotion() {
    activeController.current?.abort();
    activeController.current = null;
    setDecision(null);
    setOutputAgentId(null);
    setSubject('');
    setError(null);
    setPhase('compose');
    setIsExecuting(false);
  }

  function openHistory() {
    if (!archiveWarning) setHistory(loadDecisionHistory());
    setHistoryOpen(true);
  }

  async function runDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isExecuting) return;
    const normalizedSubject = subject.trim();
    if (!normalizedSubject) {
      setError(t('original.emptyMotion'));
      setPhase('error');
      return;
    }

    setError(null);
    setDecision(null);
    setOutputAgentId(null);
    setIsExecuting(true);
    setPhase('transitioning');
    activeController.current?.abort();

    const controller = new AbortController();
    activeController.current = controller;
    let polling: Promise<Decision> | null = null;

    try {
      await waitForTransition(controller.signal);
      if (!mounted.current || controller.signal.aborted) return;
      setPhase('deliberation');

      const options = { signal: controller.signal };
      const created = await service.createDecision(
        { subject: normalizedSubject, priority: 'normal', specialMotion: specialMotionOf(motionType) },
        options
      );
      if (!mounted.current || controller.signal.aborted) return;
      setDecision(created);

      polling = pollDecisionUntilTerminal(service, created.id, {
        ...options,
        onDecision: (nextDecision) => { if (mounted.current) setDecision(nextDecision); },
      });
      const execution = await service.executeDecision(created.id, options);
      const completed = isTerminalDecision(execution) ? execution : await polling;
      controller.abort();
      await polling.catch(() => undefined);
      if (!mounted.current) return;
      setDecision(completed);
      {
        const entry = createDecisionHistoryEntry(completed, 'standard', [], configs);
        const next = prependDecisionHistory(archiveWarning ? history : loadDecisionHistory(), entry);
        setHistory(next);
        setArchiveWarning(!saveDecisionHistory(next));
      }
      setPhase(completed.status === 'failed' ? 'error' : 'final');
      if (completed.status === 'failed') setError(t('original.failed'));
    } catch (cause) {
      const shouldReport = mounted.current && activeController.current === controller;
      controller.abort();
      await polling?.catch(() => undefined);
      if (shouldReport) {
        setError(localizeError(cause, t));
        setPhase('error');
      }
    } finally {
      if (activeController.current === controller) activeController.current = null;
      if (mounted.current) setIsExecuting(false);
    }
  }

  const composerCollapsed = phase === 'transitioning' || phase === 'deliberation' || phase === 'final';

  return (
    <main className={`direct-link-page phase-${phase}`} data-layout={layoutMode} data-phase={phase}>
      <p className="direct-link-live-status" aria-live={phase === 'error' ? 'assertive' : 'polite'}>
        {animeOriginalStatus(phase, decision, outcome, error, t)}
      </p>
      <div className="direct-link-workspace">
        <section className="terminal-screen" aria-label={t('original.terminal')}>
          <MagiTerminalGraphic decision={decision} outcome={outcome} ruling={phase === 'final' && decision && canRule(decision) ? composer : null} configs={configs} layoutMode={layoutMode} phase={phase} subject={subject} onOpenConfig={(id) => {
            if (phase === 'transitioning' || phase === 'deliberation' || phase === 'final') setOutputAgentId(id);
            else { setOutputAgentId(null); setSelectedAgentId(id); }
          }} />
          {archiveWarning || storageWarning ? <p className="direct-history-warning" role="status">{t('original.storageWarning')}</p> : null}
        </section>
        <MotionComposer
          collapsed={composerCollapsed}
          completed={phase === 'final'}
          error={error}
          isExecuting={isExecuting}
          subject={subject}
          motionType={motionType}
          onMotionTypeChange={setMotionType}
          onNewMotion={resetMotion}
          toolbar={
            <nav className="direct-link-controls" aria-label={t('nav.label')}>
              <button className="direct-link-control-button direct-history-trigger" type="button" aria-label={t('common.history')} title={t('common.history')} aria-haspopup="dialog" onClick={openHistory}><DirectControlIcon name="history" /></button>
              <span className="direct-link-controls__separator" aria-hidden="true" />
              <RuntimeSettings
                runtime={runtime}
                selectedAgentId={selectedAgentId}
                onCloseNode={() => setSelectedAgentId(null)}
                variant="original"
                renderEntry={({ openOverall, openSettingBook }) => <>
                  <button className="direct-link-control-button" type="button" aria-label={t('nav.settings')} title={t('nav.settings')} onClick={openOverall}><DirectControlIcon name="settings" /></button>
                  <button className="direct-link-control-button" type="button" aria-label={t('common.settingBook')} title={t('common.settingBook')} onClick={openSettingBook}><DirectControlIcon name="book" /></button>
                </>}
              />
              <a className="direct-link-control-button" href="https://github.com/DouyuShinyruo/EVA-Magi-AI" target="_blank" rel="noopener noreferrer" aria-label={t('nav.github')} title={t('nav.github')}><GitHubIcon /></a>
              {onSwitchMode ? <HomeModeSwitch mode="original" variant="original" onSwitch={onSwitchMode} /> : null}
              <LanguageSelector variant="original" />
            </nav>
          }
          onChange={(value) => {
            setSubject(value);
            setDecision(null);
            setOutputAgentId(null);
            if (error) {
              setError(null);
              setPhase('compose');
            }
          }}
          onSubmit={(event) => void runDecision(event)}
        />
      </div>

      {outputAgentId ? <NodeOutputDialog agentId={outputAgentId} decision={decision}
        name={agentDisplayName(configs[outputAgentId], outputAgentId)} error={error}
        onClose={() => setOutputAgentId(null)} /> : null}
      {historyOpen ? <HistoryArchive entries={history} onRule={ruleRecord} onClose={() => setHistoryOpen(false)} /> : null}
    </main>
  );
}

const hotGlobal = globalThis as typeof globalThis & { __decisionHomeAnimeOriginalRoot?: ReturnType<typeof createRoot> };
const standaloneRoot = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-anime-original-root]');

if (standaloneRoot) {
  const root = hotGlobal.__decisionHomeAnimeOriginalRoot ?? createRoot(standaloneRoot);
  hotGlobal.__decisionHomeAnimeOriginalRoot = root;
  root.render(<DecisionHomeAnimeOriginal />);
}
