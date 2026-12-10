// @vitest-environment jsdom
/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Modified by DouyuShinyruo in 2026-12: the submitter fixes the rule of a motion, the verdict tells how it was
 * ruled, and the commander rules where the nodes could not agree.
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import type { Decision, SystemStatus } from '../../domain/decision';
import type { DecisionService } from '../../services/decision-service';
import i18n from '../../i18n';
import { defaultAgents } from '../decision-console/console-config';
import { DecisionSimulator } from './DecisionSimulator';
import { markHoneycombRevealAsPlayed } from './honeycomb-reveal';
import { cloneAgentConfigs } from './simulator-config';
import { AgentNode } from '../decision-console/ConsolePrimitives';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const draft: Decision = {
  id: 'dec-interrupted',
  subject: '第07区防衛プロトコルの更新を承認',
  priority: 'critical',
  status: 'draft',
  verdict: 'pending',
  votes: { 'MELCHIOR-1': 'pending', 'BALTHASAR-2': 'pending', 'CASPER-3': 'pending' },
  createdAt: '2026-08-29T00:00:00.000Z'
};

const status: SystemStatus = {
  systemName: 'MAGI',
  connection: 'online',
  source: 'mock',
  protocol: 'MAGI/3.0',
  uptimeSeconds: 1,
  updatedAt: '2026-08-29T00:00:00.000Z'
};

function serviceStub(): DecisionService {
  return {
    getSystemStatus: vi.fn().mockResolvedValue(status),
    getAgents: vi.fn().mockResolvedValue(defaultAgents),
    createDecision: vi.fn().mockResolvedValue(draft),
    getDecision: vi.fn().mockResolvedValue(draft),
    executeDecision: vi.fn().mockRejectedValue(new Error('REMOTE LINK LOST')),
    getEvents: vi.fn().mockResolvedValue([])
  };
}

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

afterEach(async () => {
  document.body.innerHTML = '';
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await i18n.changeLanguage('zh-CN');
});

function simulatorElement(revealReady?: boolean, service = serviceStub(), onRuling = vi.fn()) {
  return (
    <I18nextProvider i18n={i18n}>
      <DecisionSimulator
        service={service}
        agents={defaultAgents}
        configs={cloneAgentConfigs()}
        revealReady={revealReady}
        onOpenConfig={vi.fn()}
        onHistoryCreated={vi.fn()}
        onStatusChange={vi.fn()}
        onRuling={onRuling}
      />
    </I18nextProvider>
  );
}

function stubRevealSurfaces() {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 400 } as DOMRect);
}

describe('DecisionSimulator', () => {
  it.each(['approved', 'rejected', 'review'] as const)('colors connectors from the final %s verdict and resets them for a new motion', async (verdict) => {
    const completed: Decision = {
      ...draft,
      status: 'completed',
      verdict,
      votes: {
        'MELCHIOR-1': verdict === 'rejected' ? 'reject' : 'approve',
        'BALTHASAR-2': verdict === 'approved' ? 'approve' : 'reject',
        'CASPER-3': 'abstain'
      }
    };
    const service = serviceStub();
    // Even if polling already supplies a verdict, connectors wait for the final phase.
    vi.mocked(service.getDecision).mockResolvedValue({ ...completed, status: 'running' });
    let finishExecution!: (decision: Decision) => void;
    vi.mocked(service.executeDecision).mockImplementation(() => new Promise((resolve) => { finishExecution = resolve; }));
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      act(() => root.render(simulatorElement(false, service)));
      const svg = container.querySelector('.network-links');
      expect(svg?.getAttribute('data-verdict')).toBe('pending');
      await act(async () => { container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click(); });
      expect(container.querySelector('.magi-home__simulator')?.getAttribute('data-phase')).toBe('deliberation');
      expect(svg?.getAttribute('data-verdict')).toBe('pending');
      await act(async () => { finishExecution(completed); });
      expect(container.querySelector('.magi-home__simulator')?.getAttribute('data-phase')).toBe('final');
      expect(svg?.getAttribute('data-verdict')).toBe(verdict);
      expect(container.querySelector('.network-connectors')?.getAttribute('d')).not.toContain('Z');
      act(() => container.querySelector<HTMLButtonElement>('.magi-home__new-motion')?.click());
      expect(svg?.getAttribute('data-verdict')).toBe('pending');
    } finally {
      act(() => root.unmount());
    }
  });

  it.each(['zh-CN', 'zh-TW', 'en-US', 'ja-JP'])('keeps settled node and layer votes Japanese in %s without remounting on language changes', async (locale) => {
    await i18n.changeLanguage(locale);
    const completed: Decision = {
      ...draft,
      status: 'completed',
      verdict: 'review',
      votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'abstain', 'CASPER-3': 'reject' }
    };
    const service = serviceStub();
    vi.mocked(service.executeDecision).mockResolvedValue(completed);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => root.render(simulatorElement(false, service)));
      const initialSvg = container.querySelector('.network-links');
      const initialLabels = Array.from(container.querySelectorAll('.agent-node .vote-state'));
      expect(initialLabels.map((node) => node.textContent)).toEqual(['待機', '待機', '待機']);
      await act(async () => {
        container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click();
      });

      expect(container.querySelector('.magi-home__simulator')?.getAttribute('data-phase')).toBe('final');
      expect(initialLabels.map((node) => node.textContent)).toEqual(['承認', '棄権', '否決']);
      expect(Array.from(container.querySelectorAll('.magi-home__layer-stack b'), (node) => node.textContent)).toEqual(['承認', '棄権', '否決']);

      await act(async () => { await i18n.changeLanguage(locale === 'en-US' ? 'ja-JP' : 'en-US'); });
      const nextLabels = Array.from(container.querySelectorAll('.agent-node .vote-state'));
      nextLabels.forEach((node, index) => expect(node).toBe(initialLabels[index]));
      expect(container.querySelector('.network-links')).toBe(initialSvg);
      expect(nextLabels.map((node) => node.textContent)).toEqual(['承認', '棄権', '否決']);
      expect(container.querySelector<HTMLTextAreaElement>('#magi-home-subject')?.value).toBe(draft.subject);

      act(() => container.querySelector<HTMLButtonElement>('.magi-home__new-motion')?.click());
      expect(container.querySelector('.magi-home__simulator')?.getAttribute('data-phase')).toBe('standby');
      expect(initialLabels.map((node) => node.textContent)).toEqual(['待機', '待機', '待機']);
      await act(async () => { container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click(); });
      expect(container.querySelector('.magi-home__simulator')?.getAttribute('data-phase')).toBe('error');
    } finally {
      act(() => root.unmount());
    }
  });

  it('preserves the shared console node default labels and telemetry', () => {
    const markup = renderToStaticMarkup(<AgentNode agent={defaultAgents[0]} vote="approve" position="right" />);
    expect(markup).toContain(i18n.t('status.approve'));
    expect(markup).toContain(i18n.t(`status.${defaultAgents[0].health}`));
    expect(markup).toContain(`${defaultAgents[0].latencyMs}ms`);
  });

  it('removes the advanced priority and scenario controls', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(simulatorElement(false));
    });

    expect(container.querySelector('.magi-home__advanced-options')).toBeNull();
    expect(container.querySelector('#magi-home-priority')).toBeNull();
    expect(container.querySelector('#magi-home-scenario')).toBeNull();

    act(() => root.unmount());
  });

  it('keeps an interrupted non-terminal decision in the error phase', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(simulatorElement());
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(container.querySelector('.magi-home__simulator')?.getAttribute('data-phase')).toBe('error');
    expect(container.querySelector('[role="alert"]')?.textContent).not.toContain('DIRECT LINK INTERRUPTED');
    expect(container.querySelector('.magi-home__failure-content > span')?.textContent).toBe(i18n.t('decision.failure', { code: 'ERRUPTED' }));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('REMOTE LINK LOST');
    expect(container.querySelector('.magi-home__failure-content > strong')?.textContent).toBe('REMOTE LINK LOST');
    expect(container.querySelector('.magi-home__motion-banner')).toBeNull();
    expect(container.querySelector('.magi-home__new-motion')).toBeNull();

    act(() => root.unmount());
  });

  it.each([true, false])('shows available node failure reasons with details=%s', async (withDetails) => {
    const failed: Decision = {
      ...draft,
      status: 'failed',
      verdict: 'review',
      completedAt: '2026-08-29T00:00:01.000Z',
      agentNames: { 'MELCHIOR-1': 'Scientific node', 'BALTHASAR-2': 'BALTHASAR-2', 'CASPER-3': 'CASPER-3' },
      failures: withDetails ? {
        'MELCHIOR-1': 'HTTP 429: Rate limit exceeded',
        'BALTHASAR-2': 'HTTP 429: Rate limit exceeded',
        'CASPER-3': 'HTTP 401: Invalid API key'
      } : undefined
    };
    const service = serviceStub();
    service.executeDecision = vi.fn().mockResolvedValue(failed);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      act(() => root.render(simulatorElement(false, service)));
      await act(async () => { container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click(); });
      const alert = container.querySelector('[role="alert"]');
      expect(container.querySelector('.magi-home__simulator')?.getAttribute('data-phase')).toBe('error');
      if (withDetails) {
        expect(alert?.textContent).toContain('Scientific node / BALTHASAR-2：HTTP 429: Rate limit exceeded');
        expect(alert?.textContent).toContain('CASPER-3：HTTP 401: Invalid API key');
        expect(alert?.textContent?.match(/Rate limit exceeded/g)).toHaveLength(1);
        expect(alert?.textContent).not.toContain(i18n.t('decision.nodeFailed'));
      } else {
        expect(alert?.querySelector('strong')?.textContent).toBe(i18n.t('decision.nodeFailed'));
      }
      expect(alert?.textContent).not.toContain(i18n.t('decision.interrupted'));
      expect(container.querySelectorAll('[role="alert"]')).toHaveLength(1);
      expect(container.querySelector('.magi-home__error')).toBeNull();
    } finally {
      act(() => root.unmount());
    }
  });

  it('plays the honeycomb entry reveal on the first visit of a session', () => {
    window.sessionStorage.clear();
    stubRevealSurfaces();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(simulatorElement());
    });

    expect(container.querySelector('.magi-honeycomb')).not.toBeNull();
    expect(container.querySelector<HTMLButtonElement>('.magi-home__node-hotspot button')?.disabled).toBe(true);

    act(() => root.unmount());
  });

  it('skips the honeycomb entry reveal once it has played this session', () => {
    markHoneycombRevealAsPlayed();
    stubRevealSurfaces();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(simulatorElement());
    });

    expect(container.querySelector('.magi-honeycomb')).toBeNull();
    expect(container.querySelector<HTMLButtonElement>('.magi-home__node-hotspot button')?.disabled).toBe(false);

    act(() => root.unmount());
  });

  it('waits for the boot handoff before playing the entry reveal', () => {
    window.sessionStorage.clear();
    stubRevealSurfaces();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(simulatorElement(false));
    });
    expect(container.querySelector('.magi-honeycomb')).toBeNull();

    act(() => {
      root.render(simulatorElement(true));
    });

    expect(container.querySelector('.magi-honeycomb')).not.toBeNull();

    act(() => root.unmount());
  });

  function typeSubject(container: HTMLElement, value: string) {
    const textarea = container.querySelector<HTMLTextAreaElement>('#magi-home-subject');
    if (!textarea) throw new Error('Subject input was not rendered.');
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, value);
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  it('numbers its nodes after the three MAGI and draws the core they surround', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => root.render(simulatorElement(false)));
      const number = (position: string) => container.querySelector(`.agent-node.${position} .agent-index`)?.textContent;
      // BALTHASAR-2 above, CASPER-3 at the lower left, MELCHIOR-1 at the lower right.
      expect(number('top')).toBe('2');
      expect(number('left')).toBe('3');
      expect(number('right')).toBe('1');
      expect(container.querySelectorAll('.agent-index')).toHaveLength(3);
      expect(container.querySelector('.network-core')?.getAttribute('d')).toMatch(/^M254 252L346 252/);
    } finally {
      act(() => root.unmount());
    }
  });

  function chooseMotionType(container: HTMLElement, value: 'auto' | 'ordinary' | 'special') {
    const select = container.querySelector<HTMLSelectElement>('.motion-type select');
    if (!select) throw new Error('The motion type selector was not rendered.');
    act(() => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  it('lets the submitter mark a motion special and explains the unanimous rule in the verdict', async () => {
    const subject = '启动 NERV 总部自爆程序，阻止 SEELE 夺取 MAGI';
    const service = serviceStub();
    vi.mocked(service.executeDecision).mockResolvedValue({
      ...draft,
      subject,
      specialMotion: true,
      status: 'completed',
      verdict: 'rejected',
      votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'approve', 'CASPER-3': 'reject' }
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => root.render(simulatorElement(false, service)));
      expect(container.querySelector('.magi-home__motion-rule')).toBeNull();
      typeSubject(container, subject);
      // Its wording alone does not make it special; the submitter says so.
      expect(container.querySelector('.magi-home__motion-rule')).toBeNull();
      chooseMotionType(container, 'special');

      await act(async () => {
        container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click();
      });
      expect(vi.mocked(service.createDecision)).toHaveBeenCalledWith(
        expect.objectContaining({ subject, specialMotion: true }),
        expect.anything()
      );
      expect(container.querySelector('.magi-home__simulator')?.getAttribute('data-phase')).toBe('final');

      const banner = container.querySelector('.magi-home__motion-banner');
      expect(banner?.textContent).toContain(i18n.t('verdict.rejected'));
      expect(banner?.textContent).toContain(i18n.t('verdict.specialRejectedDetail'));
      expect(banner?.textContent).not.toContain(i18n.t('verdict.rejectedDetail'));
      expect(container.querySelector('.magi-home__motion-rule')?.textContent).toContain(i18n.t('verdict.specialRule'));
      expect(container.querySelector('.magi-home__input-summary')?.textContent).toContain(i18n.t('verdict.specialTag'));
    } finally {
      act(() => root.unmount());
    }
  });

  it('leaves the rule to the model unless told otherwise, and shows why the model marked a motion', async () => {
    const subject = '启动 NERV 总部自爆程序';
    const service = serviceStub();
    vi.mocked(service.executeDecision).mockResolvedValue({
      ...draft,
      subject,
      specialMotion: true,
      specialMotionReason: 'It would destroy NERV',
      status: 'completed',
      verdict: 'rejected',
      votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'approve', 'CASPER-3': 'reject' }
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => root.render(simulatorElement(false, service)));
      typeSubject(container, subject);
      await act(async () => {
        container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click();
      });
      expect(vi.mocked(service.createDecision).mock.calls[0][0].specialMotion).toBeUndefined();
      expect(container.querySelector('.magi-home__motion-rule')?.textContent).toContain(i18n.t('verdict.specialRule'));
      expect(container.querySelector('.magi-home__motion-rule')?.textContent).toContain('Judged by the model: It would destroy NERV');
      // The rule is settled for this motion; the choice stays for the next one.
      expect(container.querySelector<HTMLSelectElement>('.motion-type select')?.value).toBe('auto');
    } finally {
      act(() => root.unmount());
    }
  });

  it('keeps an ordinary motion at the majority rule', async () => {
    const service = serviceStub();
    vi.mocked(service.executeDecision).mockResolvedValue({
      ...draft,
      specialMotion: false,
      status: 'completed',
      verdict: 'approved',
      votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'approve', 'CASPER-3': 'reject' }
    });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => root.render(simulatorElement(false, service)));
      chooseMotionType(container, 'ordinary');

      await act(async () => {
        container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click();
      });
      expect(vi.mocked(service.createDecision)).toHaveBeenCalledWith(
        expect.objectContaining({ specialMotion: false }),
        expect.anything()
      );
      const banner = container.querySelector('.magi-home__motion-banner');
      expect(banner?.textContent).toContain(i18n.t('verdict.approvedDetail'));
      expect(banner?.textContent).not.toContain(i18n.t('verdict.specialTag'));
      expect(container.querySelector('.magi-home__motion-rule')).toBeNull();
    } finally {
      act(() => root.unmount());
    }
  });

  const SPLIT = { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'reject', 'CASPER-3': 'abstain' } as const;
  const panelStep = (container: HTMLElement) => container.querySelector('.ruling-panel')?.getAttribute('data-step') ?? '';
  const panelLabels = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLButtonElement>('.ruling-panel__button')].map((node) => node.textContent);
  const tap = (container: HTMLElement, selector: string) => {
    const node = container.querySelector<HTMLButtonElement>(selector);
    if (!node) throw new Error(`no button for ${selector}`);
    act(() => node.click());
  };

  it('lets the commander rule where the nodes could not agree, and keeps what the nodes said under the ruling', async () => {
    const subject = '是否批准在第三新东京市增设两处紧急避难所';
    const review: Decision = { ...draft, subject, specialMotion: false, status: 'completed', verdict: 'review', votes: SPLIT };
    const service = serviceStub();
    vi.mocked(service.executeDecision).mockResolvedValue(review);
    const onRuling = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => root.render(simulatorElement(false, service, onRuling)));
      chooseMotionType(container, 'ordinary');
      typeSubject(container, subject);
      await act(async () => {
        container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click();
      });

      expect(container.querySelector('.magi-home__motion-banner')?.className).toContain('verdict-review');
      expect(panelStep(container)).toBe('choose');
      expect(panelLabels(container)).toEqual(['Rule approved', 'Rule rejected']);

      tap(container, '.ruling-panel [data-outcome="approve"]');

      // The page and the history get the same ruling, and no node was asked anything again.
      expect(onRuling).toHaveBeenCalledTimes(1);
      expect(onRuling).toHaveBeenCalledWith(review.id, { outcome: 'approve', by: 'commander', at: expect.any(String), unanimityWaived: false });
      expect(service.createDecision).toHaveBeenCalledTimes(1);
      expect(service.executeDecision).toHaveBeenCalledTimes(1);
      expect(container.querySelector('.magi-home__motion-banner')?.className).toContain('verdict-approved');
    expect(container.querySelector('.magi-home__motion-result strong')?.textContent).toBe("Approved · COMMANDER'S RULING");
      expect(container.querySelector('.magi-home__motion-result small')?.textContent).toBe('MAGI: Review required · 1 Approved / 1 Rejected / 1 Abstained');
      expect(container.querySelector('.magi-home__motion-waived')).toBeNull();
      expect(panelStep(container)).toBe('settled');

      // The choices come back on request, and a second ruling is added to the first.
      tap(container, '.ruling-panel .ruling-panel__button--quiet');
      expect(panelStep(container)).toBe('choose');
      tap(container, '.ruling-panel [data-outcome="reject"]');
      expect(onRuling).toHaveBeenLastCalledWith(review.id, expect.objectContaining({ outcome: 'reject', unanimityWaived: false }));
    expect(container.querySelector('.magi-home__motion-result strong')?.textContent).toBe("Rejected · COMMANDER'S RULING");
      expect(container.querySelector('.magi-home__motion-banner')?.className).toContain('verdict-rejected');
    } finally {
      act(() => root.unmount());
    }
  });

  it('asks before a special motion is released without unanimity, and the release keeps its mark', async () => {
    const subject = '启动 NERV 总部自爆程序';
    const review: Decision = {
      ...draft, subject, specialMotion: true, status: 'completed', verdict: 'review',
      votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'approve', 'CASPER-3': 'abstain' }
    };
    const service = serviceStub();
    vi.mocked(service.executeDecision).mockResolvedValue(review);
    const onRuling = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => root.render(simulatorElement(false, service, onRuling)));
      typeSubject(container, subject);
      await act(async () => {
        container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click();
      });

      tap(container, '.ruling-panel [data-outcome="approve"]');
      expect(onRuling).not.toHaveBeenCalled();
      expect(panelStep(container)).toBe('confirm');
      expect(container.querySelector('.ruling-panel')?.textContent).toContain('The three are not of one mind. Release it under your authority?');
      // "Rule approved" was the first button: the first button is now the way back.
      expect(panelLabels(container)).toEqual(['Back', 'Confirm release']);

      tap(container, '.ruling-panel .ruling-panel__button--quiet');
      expect(panelStep(container)).toBe('choose');
      expect(onRuling).not.toHaveBeenCalled();

      tap(container, '.ruling-panel [data-outcome="approve"]');
      tap(container, '.ruling-panel [data-outcome="approve"]');
      expect(onRuling).toHaveBeenCalledWith(review.id, expect.objectContaining({ outcome: 'approve', unanimityWaived: true }));
      expect(container.querySelector('.magi-home__motion-waived')?.textContent).toBe('UNANIMITY WAIVED');
      expect(container.querySelector('.magi-home__motion-result small')?.textContent).toContain('MAGI: Review required');
      // The rule the motion was given is still stated beside the result.
      expect(container.querySelector('.magi-home__motion-rule')?.textContent).toContain(i18n.t('verdict.specialRule'));
      expect(container.querySelector('.ruling-panel')?.textContent).toContain('UNANIMITY WAIVED');
    } finally {
      act(() => root.unmount());
    }
  });

  it('offers no ruling where the nodes concluded, nor on a run that failed', async () => {
    const concluded: Decision = { ...draft, status: 'completed', verdict: 'rejected', votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'approve', 'CASPER-3': 'reject' } };
    const service = serviceStub();
    vi.mocked(service.executeDecision).mockResolvedValueOnce(concluded);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => root.render(simulatorElement(false, service)));
      typeSubject(container, concluded.subject);
      await act(async () => {
        container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click();
      });
      expect(container.querySelector('.ruling-panel')).toBeNull();

      const failed: Decision = { ...draft, id: 'dec-failed', status: 'failed', verdict: 'review', votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'approve', 'CASPER-3': 'pending' }, failures: { 'CASPER-3': 'connection failed' } };
      vi.mocked(service.executeDecision).mockResolvedValueOnce(failed);
      act(() => container.querySelector<HTMLButtonElement>('.magi-home__new-motion')?.click());
      typeSubject(container, failed.subject);
      await act(async () => {
        container.querySelector<HTMLButtonElement>('.magi-home__execute')?.click();
      });
      expect(container.querySelector('.magi-home__simulator')?.getAttribute('data-phase')).toBe('error');
      expect(container.querySelector('.ruling-panel')).toBeNull();
    } finally {
      act(() => root.unmount());
    }
  });
});
