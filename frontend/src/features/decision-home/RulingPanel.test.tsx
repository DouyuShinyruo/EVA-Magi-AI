// @vitest-environment jsdom
/*
 * Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 */
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Decision } from '../../domain/decision';
import { appendRuling, createRuling } from '../../domain/ruling';
import i18n from '../../i18n';
import { defaultAgents } from '../decision-console/console-config';
import { cloneAgentConfigs } from './simulator-config';
import { createDecisionHistoryEntry } from './simulator-responses';
import { RulingPanel, RulingRecordList } from './RulingPanel';
import type { DecisionHistoryEntry } from './simulator-types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FIRST = '2026-12-09T02:00:00.000Z';
const LATER = '2026-12-09T02:01:00.000Z';
const handles: Array<{ root: Root }> = [];

function reviewEntry(specialMotion?: boolean): DecisionHistoryEntry {
  const decision: Decision = {
    id: 'decision-review',
    subject: '是否启动 NERV 总部自毁程序',
    priority: 'critical',
    specialMotion,
    status: 'completed',
    verdict: 'review',
    votes: { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': specialMotion ? 'approve' : 'abstain', 'CASPER-3': specialMotion ? 'abstain' : 'reject' },
    createdAt: '2026-12-09T01:59:58.000Z',
    completedAt: '2026-12-09T02:00:00.000Z'
  };
  return createDecisionHistoryEntry(decision, 'standard', defaultAgents, cloneAgentConfigs());
}

function mount(element: ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(element));
  const handle = { root, container };
  handles.push(handle);
  return handle;
}

function click(container: HTMLElement, selector: string) {
  const node = container.querySelector<HTMLButtonElement>(selector);
  if (!node) throw new Error(`no button for ${selector}`);
  act(() => node.click());
}

const labels = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLButtonElement>('.ruling-panel__button')].map((node) => node.textContent);
const text = (container: HTMLElement) => container.querySelector('.ruling-panel__text')?.textContent ?? '';
const step = (container: HTMLElement) => container.querySelector('.ruling-panel')?.getAttribute('data-step') ?? '';

beforeEach(async () => {
  await i18n.changeLanguage('en-US');
});

afterEach(() => {
  handles.splice(0).forEach(({ root }) => act(() => root.unmount()));
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('RulingPanel', () => {
  it('offers the two choices on a count that went to review', () => {
    const { container } = mount(<RulingPanel record={reviewEntry()} onRule={vi.fn()} />);

    expect(step(container)).toBe('choose');
    expect(container.querySelector('.ruling-panel')?.getAttribute('data-tone')).toBe('review');
    expect(text(container)).toBe('MAGI reached no verdict. The commander makes the call.');
    expect(labels(container)).toEqual(['Rule approved', 'Rule rejected']);
    expect(container.querySelector('.ruling-panel__title')?.textContent).toBe("COMMANDER'S RULING");
    // Nothing stands yet, so nothing is on record.
    expect(container.querySelector('.ruling-record')).toBeNull();
  });

  it('rules on an ordinary motion without asking', () => {
    const onRule = vi.fn();
    const { container } = mount(<RulingPanel record={reviewEntry()} onRule={onRule} />);

    click(container, '[data-outcome="approve"]');
    expect(onRule).toHaveBeenCalledTimes(1);
    expect(onRule).toHaveBeenCalledWith('approve');
  });

  it('asks before a special motion is released, and its yes is not where the choice was', () => {
    const onRule = vi.fn();
    const { container } = mount(<RulingPanel record={reviewEntry(true)} onRule={onRule} />);

    click(container, '[data-outcome="approve"]');
    expect(onRule).not.toHaveBeenCalled();
    expect(step(container)).toBe('confirm');
    expect(container.querySelector('.ruling-panel')?.getAttribute('data-tone')).toBe('release');
    expect(text(container)).toBe('The three are not of one mind. Release it under your authority?');
    // "Rule approved" was the first button; the first button is now the way back.
    expect(labels(container)).toEqual(['Back', 'Confirm release']);

    click(container, '.ruling-panel__button--quiet');
    expect(onRule).not.toHaveBeenCalled();
    expect(step(container)).toBe('choose');

    click(container, '[data-outcome="approve"]');
    click(container, '[data-outcome="approve"]');
    expect(onRule).toHaveBeenCalledTimes(1);
    expect(onRule).toHaveBeenCalledWith('approve');
  });

  it('rejects a special motion without asking', () => {
    const onRule = vi.fn();
    const { container } = mount(<RulingPanel record={reviewEntry(true)} onRule={onRule} />);

    click(container, '[data-outcome="reject"]');
    expect(step(container)).toBe('choose');
    expect(onRule).toHaveBeenCalledWith('reject');
  });

  it('says what stands, marks a release that broke unanimity, and offers a way to rule again', () => {
    const onRule = vi.fn();
    const review = reviewEntry(true);
    const released = appendRuling(review, createRuling(review, 'approve', FIRST));
    const { container } = mount(<RulingPanel record={released} onRule={onRule} />);

    expect(step(container)).toBe('settled');
    expect(container.querySelector('.ruling-panel')?.getAttribute('data-tone')).toBe('approved');
    expect(text(container)).toBe('Rule approved · UNANIMITY WAIVED');
    expect(labels(container)).toEqual(['Rule again']);

    click(container, '.ruling-panel__button--quiet');
    expect(step(container)).toBe('choose');
    expect(labels(container)).toEqual(['Rule approved', 'Rule rejected', 'Cancel']);

    click(container, '.ruling-panel__button--quiet');
    expect(step(container)).toBe('settled');
    expect(onRule).not.toHaveBeenCalled();
  });

  it('starts over for another record', () => {
    const onRule = vi.fn();
    const review = reviewEntry(true);
    const released = appendRuling(review, createRuling(review, 'approve', FIRST));
    const { container, root } = mount(<RulingPanel record={released} onRule={onRule} />);
    click(container, '.ruling-panel__button--quiet');
    expect(step(container)).toBe('choose');

    // Another count is shown in the same place: the choices are not left open, nor a question half asked.
    act(() => root.render(<RulingPanel record={{ ...released, id: 'decision-elsewhere' }} onRule={onRule} />));
    expect(step(container)).toBe('settled');
  });

  it('gives the focus to the button that takes the place of the one tapped', () => {
    const review = reviewEntry(true);
    const released = appendRuling(review, createRuling(review, 'approve', FIRST));
    const { container } = mount(<RulingPanel record={released} onRule={vi.fn()} />);

    click(container, '.ruling-panel__button--quiet');
    expect(document.activeElement).toBe(container.querySelector('[data-outcome="approve"]'));
    click(container, '.ruling-panel__button--quiet');
    expect(document.activeElement).toBe(container.querySelector('.ruling-panel__button--quiet'));
  });

  it('keeps every ruling on record, oldest first, and says which stands', () => {
    const review = reviewEntry(true);
    const released = appendRuling(review, createRuling(review, 'approve', FIRST));
    const withdrawn = appendRuling(released, createRuling(released, 'reject', LATER));
    const { container } = mount(<RulingRecordList rulings={withdrawn.rulings ?? []} />);

    const rows = [...container.querySelectorAll('li')];
    expect(rows.map((row) => row.getAttribute('data-outcome'))).toEqual(['approve', 'reject']);
    expect(rows.map((row) => row.querySelector('strong')?.textContent)).toEqual(['Rule approved', 'Rule rejected']);
    expect(rows[0].querySelector('.ruling-record__waived')?.textContent).toBe('UNANIMITY WAIVED');
    expect(rows[1].querySelector('.ruling-record__waived')).toBeNull();
    expect(rows[0].getAttribute('data-current')).toBeNull();
    expect(rows[1].getAttribute('data-current')).toBe('true');
    expect(rows[1].querySelector('i')?.textContent).toBe('STANDS');
    expect(rows[0].querySelector('time')?.getAttribute('datetime')).toBe(FIRST);
  });

  it('sets no record where there is none', () => {
    const { container } = mount(<RulingRecordList rulings={[]} />);
    expect(container.querySelector('.ruling-record')).toBeNull();
  });
});
