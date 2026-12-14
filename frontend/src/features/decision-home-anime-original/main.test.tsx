// @vitest-environment jsdom
/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Modified by DouyuShinyruo in 2026-12: the submitter fixes the rule of a motion, the status tells how it was ruled,
 * the settled verdict is written on the screen, the commander rules where the nodes went to review, and the key
 * entered for a node is kept in the browser.
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Decision } from '../../domain/decision';
import type { DecisionService } from '../../services/decision-service';
import i18n from '../../i18n';
import { DecisionHomeAnimeOriginal } from './main';
import { loadDecisionHistory } from '../decision-home/history-store';
import { AGENT_CONFIG_STORAGE_KEY } from '../../storage/agent-config-store';
import { defaultAgentPrompts } from '../../domain/agent-config';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const draft: Decision = {
  id: 'dec-origin',
  subject: '第三新东京市应急供电方案',
  priority: 'normal',
  status: 'draft',
  verdict: 'pending',
  votes: { 'MELCHIOR-1': 'pending', 'BALTHASAR-2': 'pending', 'CASPER-3': 'pending' },
  createdAt: '2026-08-28T00:00:00.000Z',
};

const running: Decision = {
  ...draft,
  status: 'running',
  votes: { ...draft.votes, 'MELCHIOR-1': 'approve' },
};

const completed: Decision = {
  ...draft,
  status: 'completed',
  verdict: 'approved',
  votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'approve', 'CASPER-3': 'reject' },
  completedAt: '2026-08-28T00:00:02.000Z',
};

interface RenderHandle {
  container: HTMLElement;
  root: Root;
}

const handles: RenderHandle[] = [];

function serviceStub(overrides: Partial<DecisionService> = {}): DecisionService {
  return {
    getSystemStatus: vi.fn(),
    getAgents: vi.fn(),
    createDecision: vi.fn().mockResolvedValue(draft),
    getDecision: vi.fn().mockResolvedValue(completed),
    executeDecision: vi.fn().mockResolvedValue(completed),
    getEvents: vi.fn().mockResolvedValue([]),
    ...overrides,
  } as DecisionService;
}

function installMatchMedia(reducedMotion = false) {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })));
}

function renderOrigin(service: DecisionService): RenderHandle {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<DecisionHomeAnimeOriginal service={service} />));
  const handle = { container, root };
  handles.push(handle);
  return handle;
}

function fillTextarea(element: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function advance(milliseconds: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

function phase(container: HTMLElement) {
  return container.querySelector('.direct-link-page')?.getAttribute('data-phase');
}

/** A press on a control that is drawn in the picture of the terminal. */
function pressInPicture(container: HTMLElement, selector: string) {
  act(() => {
    container.querySelector<SVGGElement>(selector)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

const rulingChoices = (container: HTMLElement) =>
  [...container.querySelectorAll<SVGGElement>('.ruling-block__button')].map((node) => node.getAttribute('aria-label'));

const verdictLine = (container: HTMLElement) => container.querySelector('.verdict-line');

/** A motion is submitted and the nodes have had their say. */
async function deliberate(container: HTMLElement, subject = draft.subject) {
  fillTextarea(container.querySelector('textarea')!, subject);
  act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')!.click());
  await advance(960);
}

describe('DecisionHomeAnimeOriginal', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('ja-JP');
    vi.useFakeTimers();
    installMatchMedia();
    window.localStorage.clear();
    window.sessionStorage.clear();
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value() { this.setAttribute('open', ''); },
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value() { this.removeAttribute('open'); },
    });
  });

  afterEach(() => {
    handles.splice(0).forEach(({ root }) => {
      act(() => root.unmount());
    });
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('rejects an empty agenda without calling the decision service', () => {
    const service = serviceStub();
    const { container } = renderOrigin(service);

    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')?.click());

    expect(phase(container)).toBe('error');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('議題を入力');
    expect(service.createDecision).not.toHaveBeenCalled();
  });

  it('opens an empty local archive without losing the draft and closes it', () => {
    const { container } = renderOrigin(serviceStub());
    fillTextarea(container.querySelector('textarea')!, '未提交的议题');
    act(() => container.querySelector<HTMLButtonElement>('.direct-history-trigger')!.click());
    expect(container.querySelector('dialog.direct-history')?.hasAttribute('open')).toBe(true);
    expect(container.querySelector('.direct-history')?.textContent).toContain('履歴はありません');
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="履歴を閉じる"]')!.click());
    expect(container.querySelector('.direct-history')).toBeNull();
    expect(container.querySelector('textarea')?.value).toBe('未提交的议题');
  });

  it('places icon navigation beside the motion composer heading', () => {
    const { container } = renderOrigin(serviceStub());
    const workspace = container.querySelector('.direct-link-workspace');
    const composer = workspace?.querySelector('.motion-composer');
    const toolbar = composer?.querySelector('.direct-link-controls');
    const iconButtons = [...(toolbar?.querySelectorAll<HTMLElement>('.direct-link-control-button') ?? [])];

    expect(workspace?.querySelector('.terminal-screen')?.nextElementSibling).toBe(composer);
    expect(toolbar?.parentElement).toBe(composer?.querySelector('.motion-composer__header'));
    expect(toolbar?.parentElement?.querySelector('.motion-composer__heading')).not.toBeNull();
    expect(iconButtons.map((button) => button.getAttribute('aria-label'))).toEqual(['履歴', '設定', '設定書', 'GitHub リポジトリ']);
    expect(iconButtons.every((button) => button.querySelector('svg') !== null)).toBe(true);
    expect(toolbar?.querySelector('[role="combobox"]')).not.toBeNull();
    const repositoryLink = toolbar?.querySelector<HTMLAnchorElement>('a.direct-link-control-button');
    expect(repositoryLink?.getAttribute('href')).toBe('https://github.com/DouyuShinyruo/EVA-Magi-AI');
    expect(repositoryLink?.getAttribute('aria-label')).toBe('GitHub リポジトリ');
    expect(repositoryLink?.getAttribute('target')).toBe('_blank');
    expect(repositoryLink?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(repositoryLink?.querySelector('svg')).not.toBeNull();
    expect(repositoryLink?.nextElementSibling?.classList.contains('magi-language-selector')).toBe(true);
  });

  it('renders the three nodes, connectors, and core inside one positioned network component', () => {
    const { container } = renderOrigin(serviceStub());
    const leftCalibration = container.querySelector<SVGSVGElement>('.terminal-calibration-layer--left');
    const rightCalibration = container.querySelector<SVGSVGElement>('.terminal-calibration-layer--right');
    const information = container.querySelector<SVGSVGElement>('.terminal-information-layer');
    const connection = container.querySelector<SVGSVGElement>('.terminal-connection-layer');
    const network = container.querySelector<SVGSVGElement>('.terminal-network-layer');
    const networkComponent = container.querySelector<SVGGElement>('[data-magi-network]');

    expect(leftCalibration?.getAttribute('preserveAspectRatio')).toBe('xMinYMin meet');
    expect(rightCalibration?.getAttribute('preserveAspectRatio')).toBe('xMaxYMin meet');
    expect(information?.getAttribute('preserveAspectRatio')).toBe('xMinYMin meet');
    expect(connection?.getAttribute('preserveAspectRatio')).toBe('xMaxYMin meet');
    expect(network?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    expect(leftCalibration?.querySelector('[data-calibration-side="left"]')).not.toBeNull();
    expect(rightCalibration?.querySelector('[data-calibration-side="right"]')).not.toBeNull();
    expect(information?.querySelector('.terminal-calibration')).toBeNull();
    expect(information?.contains(container.querySelector('.terminal-header'))).toBe(true);
    expect(information?.contains(container.querySelector('.connection-data'))).toBe(false);
    expect(connection?.contains(container.querySelector('.connection-data'))).toBe(true);
    expect(network?.contains(networkComponent)).toBe(true);
    expect(networkComponent?.querySelectorAll('.agent-module')).toHaveLength(3);
    expect(networkComponent?.querySelectorAll('[data-agent-shared-edge]')).toHaveLength(3);
    networkComponent?.querySelectorAll('.agent-module').forEach((agent) => {
      expect(agent.querySelectorAll('[data-agent-shared-edge]')).toHaveLength(1);
    });
    expect(networkComponent?.querySelectorAll('[data-connector]')).toHaveLength(3);
    const core = networkComponent?.querySelector('.magi-core');
    const firstSharedEdge = networkComponent?.querySelector('[data-agent-shared-edge]');
    expect(core).not.toBeNull();
    expect(firstSharedEdge).not.toBeNull();
    if (!core || !firstSharedEdge) throw new Error('MAGI shared-edge layering was not rendered.');
    expect(core.compareDocumentPosition(firstSharedEdge) & 4).toBe(4);
    const physicalStatus = [...(connection?.querySelectorAll('text') ?? [])]
      .find((node) => node.textContent === 'L401 - BASIC READY');
    expect(physicalStatus?.getAttribute('textLength')).toBe('145');
    expect(physicalStatus?.getAttribute('lengthAdjust')).toBe('spacingAndGlyphs');
    expect(networkComponent?.dataset.positionX).toBe('0');
    expect(networkComponent?.dataset.positionY).toBe('-25');
    expect(networkComponent?.dataset.scale).toBe('1');
    expect(networkComponent?.style.transform).toBe('translate(0px, -25px) scale(1)');
  });

  it('collapses the composer, publishes partial votes, and reaches the final verdict', async () => {
    const getDecision = vi.fn().mockResolvedValueOnce(running).mockResolvedValueOnce(completed);
    const service = serviceStub({
      getDecision,
      executeDecision: vi.fn().mockResolvedValue(running),
    });
    const { container } = renderOrigin(service);
    const textarea = container.querySelector<HTMLTextAreaElement>('#direct-link-motion');
    if (!textarea) throw new Error('Motion input was not rendered.');

    fillTextarea(textarea, draft.subject);
    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')?.click());

    expect(phase(container)).toBe('transitioning');
    expect(container.querySelector('.motion-composer')?.classList.contains('is-collapsed')).toBe(true);
    expect(container.querySelector('.motion-composer')?.hasAttribute('inert')).toBe(false);
    expect(container.querySelector('.motion-composer__form')).toBeNull();
    expect(container.querySelector<HTMLButtonElement>('.direct-link-controls button[aria-label="設定"]')?.disabled).toBe(false);
    expect(container.querySelector('.agent-module')?.getAttribute('aria-disabled')).toBeNull();
    expect(container.querySelector('.agent-module')?.getAttribute('aria-label')).toContain(i18n.t('stream.title'));
    expect(container.querySelector<SVGGElement>('[data-magi-network]')?.dataset.positionY).toBe('-81');
    expect(container.querySelector<SVGGElement>('[data-magi-network]')?.style.transform).toBe('translate(0px, -81px) scale(1)');

    await advance(520);
    expect(phase(container)).toBe('deliberation');

    await advance(220);
    expect([...container.querySelectorAll('.vote-text')].map((node) => node.textContent)).toContain('承認');

    await advance(220);
    expect(phase(container)).toBe('final');
    expect(loadDecisionHistory()).toHaveLength(1);
    expect(loadDecisionHistory()[0].subject).toBe(completed.subject);
    expect(loadDecisionHistory()[0].votes).toEqual(completed.votes);
    expect(loadDecisionHistory()[0].agents['MELCHIOR-1'].connection).toBe('unknown');
    expect(JSON.stringify(loadDecisionHistory())).not.toContain('apiKey');
    expect([...container.querySelectorAll('.vote-text')].map((node) => node.textContent)).toEqual(['承認', '否決', '承認']);
    expect(container.querySelector('.motion-copy')?.textContent).toBe('RESULT OF THE DELIBERATION');
    const newMotionButton = container.querySelector<HTMLButtonElement>('.motion-composer__header .direct-link-new-motion');
    expect(newMotionButton).not.toBeNull();
    expect(container.querySelector('.terminal-screen .direct-link-new-motion')).toBeNull();

    act(() => container.querySelector<HTMLButtonElement>('.direct-link-controls button[aria-label="設定"]')?.click());
    const settingsDialog = document.body.querySelector<HTMLDialogElement>('.magi-home__config-dialog--original');
    expect(settingsDialog?.hasAttribute('open')).toBe(true);
    act(() => settingsDialog?.querySelector<HTMLInputElement>('input[value="openai-compatible"]')?.click());
    expect(settingsDialog?.querySelector<HTMLInputElement>('input[value="openai-compatible"]')?.checked).toBe(true);
    expect(settingsDialog?.querySelector('input[type="url"]')).not.toBeNull();
    act(() => settingsDialog?.querySelector<HTMLButtonElement>('.magi-home__dialog-close')?.click());

    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__header .direct-link-new-motion')?.click());
    expect(phase(container)).toBe('compose');
    expect(container.querySelector<HTMLTextAreaElement>('#direct-link-motion')?.value).toBe('');
  });

  function chooseMotionType(container: HTMLElement, value: 'auto' | 'ordinary' | 'special') {
    const select = container.querySelector<HTMLSelectElement>('.motion-type select');
    if (!select) throw new Error('The motion type selector was not rendered.');
    act(() => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  it('lets the submitter mark a motion special and reports the unanimous verdict with its tag', async () => {
    const subject = 'NERV 本部の自爆シーケンスを起動する';
    const special: Decision = { ...completed, subject, specialMotion: true, verdict: 'rejected' };
    const service = serviceStub({ executeDecision: vi.fn().mockResolvedValue(special) });
    const { container } = renderOrigin(service);
    const textarea = container.querySelector<HTMLTextAreaElement>('#direct-link-motion');
    if (!textarea) throw new Error('Motion input was not rendered.');

    fillTextarea(textarea, subject);
    chooseMotionType(container, 'special');
    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')?.click());
    expect(phase(container)).toBe('transitioning');
    await advance(520);
    expect(vi.mocked(service.createDecision)).toHaveBeenCalledWith(
      expect.objectContaining({ subject, specialMotion: true }),
      expect.anything()
    );
    await advance(440);
    expect(phase(container)).toBe('final');
    expect(container.querySelector('.direct-link-live-status')?.textContent).toContain(i18n.t('verdict.specialTag'));
    expect(container.querySelector('.system-data')?.textContent).toContain('RULE :UNANIMOUS');
    expect(loadDecisionHistory()[0].specialMotion).toBe(true);
  });

  it('writes the settled verdict on the screen once the votes are in', async () => {
    const special: Decision = { ...completed, verdict: 'rejected', specialMotion: true };
    const { container } = renderOrigin(serviceStub({ executeDecision: vi.fn().mockResolvedValue(special) }));

    expect(container.querySelector('.verdict-line')).toBeNull();

    fillTextarea(container.querySelector('textarea')!, draft.subject);
    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')!.click());
    expect(phase(container)).toBe('transitioning');
    // Nothing is settled while the nodes are still voting.
    expect(container.querySelector('.verdict-line')).toBeNull();

    await advance(960);
    expect(phase(container)).toBe('final');
    const line = container.querySelector('.verdict-line');
    expect(line?.getAttribute('data-verdict')).toBe('rejected');
    // The screen reader hears the same words from the live status.
    expect(line?.getAttribute('aria-hidden')).toBe('true');
    expect(line?.querySelector('.verdict-line__label')?.textContent).toBe(i18n.t('verdict.rejected'));
    expect(line?.querySelector('.verdict-line__detail')?.textContent).toBe(i18n.t('verdict.specialRejectedDetail'));
    // The film's own labels are left as they are.
    expect(container.querySelector('.motion-result .motion-copy')?.textContent).toBe('RESULT OF THE DELIBERATION');
    expect(container.querySelector('.motion-result .motion-title')?.textContent).toBe(`MOTION:${draft.subject}`);
  });

  it('names a settled motion that fell short of a majority as one to review', async () => {
    const review: Decision = { ...completed, verdict: 'review' };
    const { container } = renderOrigin(serviceStub({ executeDecision: vi.fn().mockResolvedValue(review) }));

    fillTextarea(container.querySelector('textarea')!, draft.subject);
    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')!.click());
    await advance(960);

    const line = container.querySelector('.verdict-line');
    expect(line?.getAttribute('data-verdict')).toBe('review');
    expect(line?.querySelector('.verdict-line__label')?.textContent).toBe(i18n.t('verdict.review'));
    expect(line?.querySelector('.verdict-line__detail')?.textContent).toBe(i18n.t('verdict.reviewDetail'));
  });

  it('lets the commander rule on a count that went to review, and keeps each ruling on record', async () => {
    const review: Decision = { ...completed, verdict: 'review' };
    const { container } = renderOrigin(serviceStub({ executeDecision: vi.fn().mockResolvedValue(review) }));
    await deliberate(container);

    expect(container.querySelector('.ruling-block')?.getAttribute('data-step')).toBe('choose');
    expect(rulingChoices(container)).toEqual([i18n.t('ruling.approve'), i18n.t('ruling.reject')]);
    // The count of the nodes is not a ruling: nothing is on record until the commander has given one.
    expect(loadDecisionHistory()[0].rulings ?? []).toEqual([]);

    pressInPicture(container, '.ruling-block__button.is-approve');

    // The big word is the ruling. What the nodes said stays under it, and none of their votes was touched.
    expect(verdictLine(container)?.getAttribute('data-verdict')).toBe('approved');
    expect(verdictLine(container)?.getAttribute('data-magi-verdict')).toBe('review');
    expect(verdictLine(container)?.getAttribute('data-ruled')).toBe('true');
    expect(verdictLine(container)?.querySelector('.verdict-line__label')?.textContent).toBe(i18n.t('ruling.classicApproved'));
    expect(verdictLine(container)?.querySelector('.verdict-line__detail')?.textContent)
      .toBe(i18n.t('ruling.magi', { verdict: i18n.t('verdict.review') }));
    expect(container.querySelector('.direct-link-live-status')?.textContent).toContain(i18n.t('ruling.classicApproved'));
    const [record] = loadDecisionHistory();
    expect(record.verdict).toBe('review');
    expect(record.votes).toEqual(review.votes);
    expect(record.rulings).toEqual([
      { outcome: 'approve', by: 'commander', at: expect.any(String), unanimityWaived: false },
    ]);

    // A ruling is changed by ruling again, never by writing over the first one.
    expect(rulingChoices(container)).toEqual([i18n.t('ruling.revise')]);
    pressInPicture(container, '.ruling-block__button.is-quiet');
    expect(container.querySelector('.ruling-block')?.getAttribute('data-step')).toBe('choose');
    expect(rulingChoices(container)).toEqual([i18n.t('ruling.approve'), i18n.t('ruling.reject'), i18n.t('ruling.cancel')]);
    pressInPicture(container, '.ruling-block__button.is-reject');
    expect(verdictLine(container)?.getAttribute('data-verdict')).toBe('rejected');
    expect(verdictLine(container)?.querySelector('.verdict-line__label')?.textContent).toBe(i18n.t('ruling.classicRejected'));
    expect(loadDecisionHistory()[0].rulings?.map((ruling) => ruling.outcome)).toEqual(['approve', 'reject']);
  });

  it('asks before a special motion is released without unanimity, and the release keeps its mark', async () => {
    const subject = 'ヤシマ作戦を実行する';
    const special: Decision = { ...completed, subject, specialMotion: true, verdict: 'review' };
    const { container } = renderOrigin(serviceStub({ executeDecision: vi.fn().mockResolvedValue(special) }));
    fillTextarea(container.querySelector('textarea')!, subject);
    chooseMotionType(container, 'special');
    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')!.click());
    await advance(960);

    pressInPicture(container, '.ruling-block__button.is-approve');
    // The first tap rules nothing. The first button is now the way back, not the yes of the release.
    expect(container.querySelector('.ruling-block')?.getAttribute('data-step')).toBe('confirm');
    expect(rulingChoices(container)).toEqual([i18n.t('ruling.back'), i18n.t('ruling.confirm')]);
    expect(loadDecisionHistory()[0].rulings ?? []).toEqual([]);

    pressInPicture(container, '.ruling-block__button.is-quiet');
    expect(container.querySelector('.ruling-block')?.getAttribute('data-step')).toBe('choose');
    expect(loadDecisionHistory()[0].rulings ?? []).toEqual([]);

    pressInPicture(container, '.ruling-block__button.is-approve');
    pressInPicture(container, '.ruling-block__button.is-release');
    expect(verdictLine(container)?.getAttribute('data-verdict')).toBe('approved');
    expect(verdictLine(container)?.classList.contains('is-waived')).toBe(true);
    expect(verdictLine(container)?.querySelector('.verdict-line__label')?.textContent).toBe(i18n.t('ruling.classicApproved'));
    expect(verdictLine(container)?.querySelector('.verdict-line__detail')?.textContent).toBe(
      i18n.t('ruling.magi', { verdict: `${i18n.t('verdict.review')} · ${i18n.t('verdict.specialTag')}` })
        + ` · ${i18n.t('ruling.waived')}`
    );
    expect(loadDecisionHistory()[0].rulings).toEqual([
      { outcome: 'approve', by: 'commander', at: expect.any(String), unanimityWaived: true },
    ]);
  });

  it('offers no ruling where the nodes concluded, nor where the run failed', async () => {
    const concluded = renderOrigin(serviceStub());
    await deliberate(concluded.container);
    expect(verdictLine(concluded.container)?.getAttribute('data-verdict')).toBe('approved');
    expect(concluded.container.querySelector('.ruling-block')).toBeNull();

    const failed = renderOrigin(serviceStub({ createDecision: vi.fn().mockRejectedValue(new Error('REMOTE LINK LOST')) }));
    await deliberate(failed.container);
    expect(phase(failed.container)).toBe('error');
    expect(failed.container.querySelector('.ruling-block')).toBeNull();
  });

  it('rules on a record from the archive, and marks in the list the ones a commander ruled', async () => {
    const review: Decision = { ...completed, verdict: 'review' };
    const { container } = renderOrigin(serviceStub({ executeDecision: vi.fn().mockResolvedValue(review) }));
    await deliberate(container);

    act(() => container.querySelector<HTMLButtonElement>('.direct-history-trigger')!.click());
    const dialog = container.querySelector<HTMLDialogElement>('dialog.direct-history')!;
    const archiveVerdict = () => dialog.querySelector('.direct-history__verdict');
    expect(archiveVerdict()?.getAttribute('data-ruled')).toBeNull();
    expect(dialog.querySelector('.direct-history__open')?.textContent).toBe(i18n.t('ruling.open'));

    act(() => { dialog.querySelector<HTMLDetailsElement>('details')!.open = true; });
    act(() => dialog.querySelector<HTMLButtonElement>('.ruling-panel [data-outcome="reject"]')!.click());

    expect(loadDecisionHistory()[0].rulings?.map((ruling) => ruling.outcome)).toEqual(['reject']);
    expect(archiveVerdict()?.getAttribute('data-ruled')).toBe('true');
    expect(archiveVerdict()?.textContent).toContain(i18n.t('ruling.title'));
    expect(dialog.querySelector('.direct-history__open')).toBeNull();
    // The verdict on the screen behind the archive follows the record, and offers to rule again.
    expect(verdictLine(container)?.getAttribute('data-verdict')).toBe('rejected');
    expect(container.querySelector('.ruling-block')?.getAttribute('data-step')).toBe('settled');

    // Ruled again from here: the first ruling is still on record under the second.
    act(() => dialog.querySelector<HTMLButtonElement>('.ruling-panel__button--quiet')!.click());
    act(() => dialog.querySelector<HTMLButtonElement>('.ruling-panel [data-outcome="approve"]')!.click());
    expect(loadDecisionHistory()[0].rulings?.map((ruling) => ruling.outcome)).toEqual(['reject', 'approve']);
    expect([...dialog.querySelectorAll('.ruling-record li')].map((row) => row.getAttribute('data-outcome'))).toEqual(['reject', 'approve']);
    // An ordinary motion is ruled without breaking anything, so it is never marked as one that did.
    expect(dialog.querySelector('.direct-history__waived')).toBeNull();
  });

  it('sets an explanation that is too long for the result column a little smaller, instead of cutting it', async () => {
    await i18n.changeLanguage('en-US');
    // The landscape layout is the one with the narrow column under the result panel.
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      matches: /orientation: landscape/.test(query),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })));
    // jsdom cannot measure text: every character is ten units wide, and every line starts at 21.
    // jsdom gives every SVG element its plain SVGElement interface, so that is where the measuring has to go.
    const prototype = SVGElement.prototype as SVGElement & { getComputedTextLength?: () => number };
    Object.defineProperty(prototype, 'getComputedTextLength', {
      configurable: true,
      value(this: SVGElement) { return (this.textContent ?? '').length * 10; },
    });
    const realComputedStyle = window.getComputedStyle.bind(window);
    vi.stubGlobal('getComputedStyle', (element: Element) => (element instanceof SVGElement && element.tagName.toLowerCase() === 'text'
      ? { fontSize: '21px' }
      : realComputedStyle(element)) as CSSStyleDeclaration);

    try {
      const special: Decision = { ...completed, verdict: 'rejected', specialMotion: true };
      const { container } = renderOrigin(serviceStub({ executeDecision: vi.fn().mockResolvedValue(special) }));

      fillTextarea(container.querySelector('textarea')!, draft.subject);
      act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')!.click());
      await advance(960);

      const detail = container.querySelector<SVGElement>('.verdict-line .verdict-line__detail');
      const label = container.querySelector<SVGElement>('.verdict-line .verdict-line__label');
      // The explanation is 370 units as measured and has 359: it gives up 3 per cent of its size and keeps every word.
      expect(detail?.style.fontSize).toBe('20.38px');
      expect(detail?.textContent).toBe(i18n.t('verdict.specialRejectedDetail'));
      expect(detail?.textContent).not.toContain('…');
      // The label fits as it is.
      expect(label?.style.fontSize).toBe('');
    } finally {
      delete prototype.getComputedTextLength;
    }
  });

  it('leaves the rule of a motion to the model unless the submitter fixes it', async () => {
    const service = serviceStub();
    const { container } = renderOrigin(service);
    const textarea = container.querySelector<HTMLTextAreaElement>('#direct-link-motion');
    if (!textarea) throw new Error('Motion input was not rendered.');
    fillTextarea(textarea, 'NERV 本部の自爆シーケンスを起動する');
    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')?.click());
    await advance(520);
    expect(vi.mocked(service.createDecision).mock.calls[0][0].specialMotion).toBeUndefined();
    // Judged ordinary: the system data carry no rule of their own.
    expect(container.querySelector('.system-data')?.textContent).not.toContain('RULE');
    await advance(440);
  });

  it.each(['zh-CN', 'zh-TW', 'en-US', 'ja-JP'])('keeps the film labels in English and the original agenda in %s', async (locale) => {
    await i18n.changeLanguage(locale);
    installMatchMedia(true);
    for (const verdict of ['approved', 'rejected', 'review'] as const) {
      const { container } = renderOrigin(serviceStub({ executeDecision: vi.fn().mockResolvedValue({ ...completed, verdict }) }));
      fillTextarea(container.querySelector('textarea')!, draft.subject);
      act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')!.click());
      await flush();
      const result = container.querySelector('.motion-result');
      expect(result?.querySelector('.motion-copy')?.textContent).toBe('RESULT OF THE DELIBERATION');
      expect(result?.querySelector('.motion-copy__verdict')).toBeNull();
      expect(result?.querySelector('.motion-title')?.textContent).toBe(`MOTION:${draft.subject}`);
      expect(result?.querySelector('title')?.textContent).toBe(draft.subject);
      expect(result?.textContent).not.toContain('03');
    }
  });

  it('restores the input and preserves the agenda when the service fails', async () => {
    const service = serviceStub({ createDecision: vi.fn().mockRejectedValue(new Error('REMOTE LINK LOST')) });
    const { container } = renderOrigin(service);
    const textarea = container.querySelector<HTMLTextAreaElement>('#direct-link-motion');
    if (!textarea) throw new Error('Motion input was not rendered.');

    fillTextarea(textarea, draft.subject);
    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')?.click());
    await advance(520);

    expect(phase(container)).toBe('error');
    expect(container.querySelector<HTMLTextAreaElement>('#direct-link-motion')?.value).toBe(draft.subject);
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('REMOTE LINK LOST');
    expect(container.querySelector('.motion-copy')?.textContent).toBe('RESULT OF THE DELIBERATION');
    expect(container.querySelector('.direct-link-live-status')?.textContent).toContain('信号異常。REMOTE LINK LOST');
  });

  it('opens node configuration after a failed decision rather than its output', async () => {
    const failed: Decision = { ...draft, status: 'failed', verdict: 'review', failures: { 'MELCHIOR-1': 'provider failure' } };
    const { container } = renderOrigin(serviceStub({ executeDecision: vi.fn().mockResolvedValue(failed), getDecision: vi.fn().mockResolvedValue(failed) }));
    fillTextarea(container.querySelector<HTMLTextAreaElement>('#direct-link-motion')!, draft.subject);
    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')!.click());
    await advance(520);
    expect(phase(container)).toBe('error');
    const node = container.querySelector<SVGGElement>('.agent-module')!;
    expect(node.getAttribute('aria-label')).toContain(i18n.t('decision.nodeConfig'));
    act(() => node.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(document.body.querySelector('.magi-home__config-dialog[open]')).not.toBeNull();
    expect(document.body.querySelector('.node-output-dialog')).toBeNull();
  });

  it('opens all three node identities and persists the configuration, the key among it', () => {
    window.localStorage.setItem(AGENT_CONFIG_STORAGE_KEY, '{}');
    const { container } = renderOrigin(serviceStub());
    const nodeButtons = [...container.querySelectorAll<SVGGElement>('.agent-module')];

    expect(nodeButtons.map((node) => node.getAttribute('aria-label'))).toEqual([
      'BALTHASAR-2 · 人格ノード設定',
      'CASPER-3 · 人格ノード設定',
      'MELCHIOR-1 · 人格ノード設定',
    ]);

    act(() => nodeButtons[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    const dialog = document.body.querySelector<HTMLDialogElement>('.magi-home__config-dialog--original');
    if (!dialog) throw new Error('Original node configuration dialog was not rendered.');
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelector('h2')?.getAttribute('aria-label')).toBe('BALTHASAR-2 ノード設定');
    const name = dialog.querySelector<HTMLInputElement>('.magi-home__name-editor input');
    expect(name?.value).toBe('BALTHASAR-2');
    if (!name) throw new Error('Inline name editor was not rendered.');
    const nameSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      nameSetter?.call(name, '生命照护');
      name.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    act(() => name.dispatchEvent(enter));
    expect(enter.defaultPrevented).toBe(true);
    expect(dialog.hasAttribute('open')).toBe(true);

    expect(dialog.querySelector('input[type="url"]')).toBeNull();
    act(() => dialog.querySelector<HTMLInputElement>('input[value="openai-compatible"]')?.click());
    const baseUrl = dialog.querySelector<HTMLInputElement>('.magi-home__config-field input[type="url"]');
    const model = dialog.querySelector<HTMLInputElement>('.magi-home__config-field input[maxlength="200"]');
    const apiKey = dialog.querySelector<HTMLInputElement>('.magi-home__api-key-input');
    if (!baseUrl || !model || !apiKey) throw new Error('Node configuration fields were not rendered.');
    const apiKeyToggle = dialog.querySelector<HTMLButtonElement>('.magi-home__api-key-toggle');
    expect(apiKey.type).toBe('password');
    expect(apiKeyToggle?.getAttribute('aria-label')).toBe('API キーを表示');
    act(() => apiKeyToggle?.click());
    expect(dialog.querySelector<HTMLInputElement>('.magi-home__api-key-input')?.type).toBe('text');
    expect(apiKeyToggle?.getAttribute('aria-label')).toBe('API キーを隠す');
    act(() => apiKeyToggle?.click());
    expect(dialog.querySelector<HTMLInputElement>('.magi-home__api-key-input')?.type).toBe('password');
    const inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      inputSetter?.call(baseUrl, 'https://example.invalid/v1');
      baseUrl.dispatchEvent(new Event('input', { bubbles: true }));
      inputSetter?.call(model, 'MAGI-SIM / CUSTOM');
      model.dispatchEvent(new Event('input', { bubbles: true }));
      inputSetter?.call(apiKey, 'sk-kept-in-the-browser');
      apiKey.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => dialog.querySelector<HTMLButtonElement>('button[type="submit"]')?.click());
    act(() => nodeButtons[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));

    expect(document.body.querySelector<HTMLInputElement>('.magi-home__config-field input[maxlength="200"]')?.value).toBe('MAGI-SIM / CUSTOM');
    expect(document.body.querySelector<HTMLInputElement>('.magi-home__name-editor input')?.value).toBe('生命照护');
    const reopenedApiKey = document.body.querySelector<HTMLInputElement>('.magi-home__api-key-input');
    expect(reopenedApiKey?.value).toBe('sk-kept-in-the-browser');
    expect(reopenedApiKey?.type).toBe('password');
    expect(window.localStorage.getItem('magi-nerv:shared-settings:v1')).toContain('sk-kept-in-the-browser');
    expect(window.sessionStorage.length).toBe(0);

    const storedBeforeReset = JSON.stringify(window.localStorage);
    act(() => dialog.querySelector<HTMLButtonElement>('.magi-home__dialog-reset')?.click());
    expect(dialog.querySelector<HTMLInputElement>('.magi-home__name-editor input')?.value).toBe('BALTHASAR-2');
    expect(dialog.querySelector<HTMLInputElement>('.magi-home__role-editor input')?.value).toBe('母性論理');
    expect(dialog.querySelector<HTMLInputElement>('input[value="mock"]')?.checked).toBe(true);
    expect(dialog.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe(defaultAgentPrompts['ja-JP']['BALTHASAR-2']);
    expect(JSON.stringify(window.localStorage)).toBe(storedBeforeReset);
    act(() => dialog.querySelector<HTMLButtonElement>('.magi-home__config-actions button[type="button"]')?.click());
    act(() => nodeButtons[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(dialog.querySelector<HTMLInputElement>('.magi-home__api-key-input')?.value).toBe('sk-kept-in-the-browser');
    expect(dialog.querySelector<HTMLInputElement>('.magi-home__name-editor input')?.value).toBe('生命照护');
    act(() => dialog.querySelector<HTMLButtonElement>('.magi-home__dialog-reset')?.click());
    act(() => dialog.querySelector<HTMLButtonElement>('button[type="submit"]')?.click());
    act(() => nodeButtons[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(dialog.querySelector<HTMLInputElement>('input[value="mock"]')?.checked).toBe(true);
    expect(dialog.querySelector<HTMLInputElement>('.magi-home__name-editor input')?.value).toBe('BALTHASAR-2');
  });

  it('has the key ready when the page is loaded again', () => {
    const enterKey = (page: RenderHandle) => {
      act(() => page.container.querySelectorAll<SVGGElement>('.agent-module')[0]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      const dialog = document.body.querySelector<HTMLDialogElement>('dialog.magi-home__config-dialog--original[open]');
      if (!dialog) throw new Error('Node configuration dialog was not rendered.');
      return dialog;
    };
    const first = enterKey(renderOrigin(serviceStub()));
    act(() => first.querySelector<HTMLInputElement>('input[value="openai-compatible"]')?.click());
    const baseUrl = first.querySelector<HTMLInputElement>('.magi-home__config-field input[type="url"]');
    const model = first.querySelector<HTMLInputElement>('.magi-home__config-field input[maxlength="200"]');
    const apiKey = first.querySelector<HTMLInputElement>('.magi-home__api-key-input');
    if (!baseUrl || !model || !apiKey) throw new Error('Node configuration fields were not rendered.');
    const inputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      inputSetter?.call(baseUrl, 'https://example.invalid/v1');
      baseUrl.dispatchEvent(new Event('input', { bubbles: true }));
      inputSetter?.call(model, 'MAGI-SIM / CUSTOM');
      model.dispatchEvent(new Event('input', { bubbles: true }));
      inputSetter?.call(apiKey, 'sk-kept-in-the-browser');
      apiKey.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => first.querySelector<HTMLButtonElement>('button[type="submit"]')?.click());
    expect(window.localStorage.getItem('magi-nerv:shared-settings:v1')).toContain('sk-kept-in-the-browser');
    expect(window.sessionStorage.length).toBe(0);

    // Another load of the page finds it where it was left, and shows it as a password still.
    const again = renderOrigin(serviceStub());
    const reopened = enterKey(again).querySelector<HTMLInputElement>('.magi-home__api-key-input');
    expect(reopened?.value).toBe('sk-kept-in-the-browser');
    expect(reopened?.type).toBe('password');
  });

  it('skips the visual hold for reduced motion', async () => {
    installMatchMedia(true);
    const { container } = renderOrigin(serviceStub());
    const textarea = container.querySelector<HTMLTextAreaElement>('#direct-link-motion');
    if (!textarea) throw new Error('Motion input was not rendered.');

    fillTextarea(textarea, draft.subject);
    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')?.click());
    await flush();

    expect(phase(container)).toBe('final');
  });

  it('aborts an in-flight decision when unmounted', async () => {
    let requestSignal: AbortSignal | undefined;
    const createDecision = vi.fn((_request, options) => {
      requestSignal = options?.signal;
      return new Promise<Decision>((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      });
    });
    const { container, root } = renderOrigin(serviceStub({ createDecision }));
    const textarea = container.querySelector<HTMLTextAreaElement>('#direct-link-motion');
    if (!textarea) throw new Error('Motion input was not rendered.');

    fillTextarea(textarea, draft.subject);
    act(() => container.querySelector<HTMLButtonElement>('.motion-composer__form button[type="submit"]')?.click());
    await advance(520);
    expect(requestSignal?.aborted).toBe(false);

    await act(async () => root.unmount());
    expect(requestSignal?.aborted).toBe(true);
    handles.splice(handles.findIndex((handle) => handle.root === root), 1);
  });
});
