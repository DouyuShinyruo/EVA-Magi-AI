/* Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Modified by DouyuShinyruo in 2026-12: special motions are ruled by unanimity, and a model judges the rule of an unclassified motion first. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DecisionEngine } from './decision-engine';
import { cloneAgentConfigs } from '../domain/agent-config';
import type { AgentProvider } from './agent-provider';
import { DecisionServiceError } from './decision-service';
import { createDecisionHistoryEntry } from './decision-history';

afterEach(() => vi.useRealTimers());
const request = { subject: 'test motion', priority: 'normal' as const };
function setup(provider: AgentProvider) {
  const configs = cloneAgentConfigs();
  const engine = new DecisionEngine(() => configs, { mock: provider, 'openai-compatible': provider, 'local-compatible': provider });
  return { configs, engine };
}
/** Approves one node after another, so that partial states can be observed. */
function staggeredApprovals(delayMs: number): AgentProvider {
  const order = ['MELCHIOR-1', 'BALTHASAR-2', 'CASPER-3'];
  return {
    validate() {},
    invoke(config, _request, signal) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve({ vote: 'approve', response: 'valid result' }), delayMs * (order.indexOf(config.agentId) + 1));
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(new DecisionServiceError('判定已取消。', 'REQUEST_ABORTED'));
        }, { once: true });
      });
    }
  };
}
describe('browser decision lifecycle', () => {
  it('publishes safe previews while votes remain pending, then replaces them with verified results', async () => {
    const finish: Array<() => void> = [];
    const { engine, configs } = setup({ validate() {}, invoke(config, _request, _signal, progress) {
      progress?.('Preview / split-key-');
      return new Promise(resolve => { finish.push(() => {
        progress?.('Preview / split-key-secret / tail');
        resolve({ vote: 'approve', response: 'Final / split-key-secret' });
      }); });
    } });
    configs['MELCHIOR-1'].apiKey = 'split-key-secret';
    const created = await engine.createDecision(request);
    await engine.executeDecision(created.id);
    const pending = await engine.getDecision(created.id);
    expect(Object.values(pending.votes)).toEqual(['pending', 'pending', 'pending']);
    expect(pending.verdict).toBe('pending');
    expect(pending.partialResponses?.['MELCHIOR-1']).toBe('Preview / ');
    expect(pending.outputs).toEqual({});
    finish.forEach(resolve => resolve());
    await vi.waitFor(async () => expect((await engine.getDecision(created.id)).status).toBe('completed'));
    const result = await engine.getDecision(created.id);
    expect(result.partialResponses).toEqual({});
    expect(result.responses?.['MELCHIOR-1']).toBe('Final / [REDACTED]');
    expect(result.verdict).toBe('approved');
  });

  it('retains a failed preview separately without creating a vote or final output', async () => {
    const { engine, configs } = setup({ validate() {}, async invoke(_config, _request, _signal, progress) {
      progress?.('Unfinished response');
      throw new DecisionServiceError('Invalid streamed result', 'INVALID_AGENT_RESULT');
    } });
    const created = await engine.createDecision(request);
    await engine.executeDecision(created.id);
    await vi.waitFor(async () => expect((await engine.getDecision(created.id)).status).toBe('failed'));
    const result = await engine.getDecision(created.id);
    expect(result.partialResponses?.['MELCHIOR-1']).toBe('Unfinished response');
    expect(result.votes['MELCHIOR-1']).toBe('pending');
    expect(result.responses).toEqual({});
    expect(result.outputs).toEqual({});
    expect(JSON.stringify(createDecisionHistoryEntry(result, 'standard', [], configs))).not.toContain('Unfinished response');
  });
  it('runs nodes concurrently, exposes partial votes and executes only once', async () => {
    vi.useFakeTimers();
    const provider = staggeredApprovals(100);
    const invoke = vi.spyOn(provider, 'invoke');
    const { engine } = setup(provider);
    const created = await engine.createDecision(request);
    expect((await engine.executeDecision(created.id)).status).toBe('running');
    expect(invoke).toHaveBeenCalledTimes(3);
    await engine.executeDecision(created.id);
    await vi.advanceTimersByTimeAsync(110);
    expect((await engine.getDecision(created.id)).votes).toEqual({ 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'pending', 'CASPER-3': 'pending' });
    await vi.runAllTimersAsync();
    expect((await engine.executeDecision(created.id)).verdict).toBe('approved');
    expect(invoke).toHaveBeenCalledTimes(3);
  });
  it('never converts two failures to abstentions or a successful verdict', async () => {
    const { engine } = setup({ validate() {}, async invoke(config) {
      if (config.agentId !== 'MELCHIOR-1') throw new Error('raw upstream body');
      return { vote: 'approve', response: 'valid result' };
    } });
    const created = await engine.createDecision(request);
    await engine.executeDecision(created.id);
    await vi.waitFor(async () => expect((await engine.getDecision(created.id)).status).toBe('failed'));
    const result = await engine.getDecision(created.id);
    expect(result.verdict).toBe('review');
    expect(result.votes['BALTHASAR-2']).toBe('pending');
    expect(result.outputs?.['MELCHIOR-1']?.response).toBe('valid result');
    expect(JSON.stringify(result)).not.toContain('raw upstream body');
  });
  it('cancels timers and reaches a failed terminal state', async () => {
    vi.useFakeTimers();
    const { engine } = setup(staggeredApprovals(100));
    const controller = new AbortController();
    const created = await engine.createDecision(request);
    await engine.executeDecision(created.id, { signal: controller.signal });
    controller.abort();
    await vi.runAllTimersAsync();
    expect((await engine.getDecision(created.id)).status).toBe('failed');
    expect(vi.getTimerCount()).toBe(0);
  });
  it('validates all nodes before making any calls', async () => {
    const invoke = vi.fn();
    const { engine } = setup({ invoke, validate(config) {
      if (config.agentId === 'CASPER-3') throw new DecisionServiceError('invalid config');
    } });
    const created = await engine.createDecision(request);
    await expect(engine.executeDecision(created.id)).rejects.toThrow('invalid config');
    expect(invoke).not.toHaveBeenCalled();
  });
  it('snapshots configuration, returns copies and redacts credentials from output', async () => {
    vi.useFakeTimers();
    const provider = staggeredApprovals(10);
    const { engine, configs } = setup(provider);
    configs['MELCHIOR-1'].apiKey = 'secret-test-key';
    configs['MELCHIOR-1'].displayName = '名称 at execution';
    configs['MELCHIOR-1'].role = '执行时角色';
    const created = await engine.createDecision({ ...request, subject: 'secret-test-key' });
    await engine.executeDecision(created.id);
    configs['MELCHIOR-1'].model = 'edited later';
    configs['MELCHIOR-1'].displayName = 'renamed later';
    configs['MELCHIOR-1'].role = '后来修改角色';
    await vi.runAllTimersAsync();
    const result = await engine.getDecision(created.id);
    expect(JSON.stringify(result)).not.toContain('secret-test-key');
    expect(result.outputs?.['MELCHIOR-1']?.model).not.toBe('edited later');
    expect(result.agentNames?.['MELCHIOR-1']).toBe('名称 at execution');
    expect(result.outputs?.['MELCHIOR-1']?.displayName).toBe('名称 at execution');
    expect(result.agentRoles?.['MELCHIOR-1']).toBe('执行时角色');
    expect(result.outputs?.['MELCHIOR-1']?.role).toBe('执行时角色');
    result.votes['MELCHIOR-1'] = 'reject';
    expect((await engine.getDecision(created.id)).votes['MELCHIOR-1']).toBe('approve');
  });

  it('rules a motion the submitter marked special by unanimity, and records that', async () => {
    const { engine } = setup({
      validate() {},
      async invoke(config) {
        return config.agentId === 'CASPER-3' ? { vote: 'reject', response: 'veto' } : { vote: 'approve', response: 'agreed' };
      }
    });
    const created = await engine.createDecision({ subject: '启动 NERV 总部自爆程序', priority: 'normal', specialMotion: true });
    expect(created.specialMotion).toBe(true);
    await engine.executeDecision(created.id);
    await vi.waitFor(async () => expect((await engine.getDecision(created.id)).status).toBe('completed'));
    const result = await engine.getDecision(created.id);
    // The same votes would pass an ordinary motion.
    expect(result.votes).toEqual({ 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'approve', 'CASPER-3': 'reject' });
    expect(result.verdict).toBe('rejected');
    expect(result.specialMotionReason).toBeUndefined();
    expect(createDecisionHistoryEntry(result, 'standard', [], cloneAgentConfigs()).specialMotion).toBe(true);
  });

  it('lets the first node connected to a model judge an unclassified motion before any node votes', async () => {
    const calls: string[] = [];
    const { engine, configs } = setup({
      validate() {},
      async judgeMotion(config, motion) {
        calls.push(`judge ${config.agentId} ${config.model} ${motion.subject}`);
        return { specialMotion: true, reason: '涉及总部自爆' };
      },
      async invoke(config, motion) {
        calls.push(`vote ${config.agentId} ${motion.specialMotion}`);
        return config.agentId === 'CASPER-3' ? { vote: 'reject', response: 'veto' } : { vote: 'approve', response: 'agreed' };
      }
    });
    // Only the second node is connected to a model, so it is the one that judges.
    configs['BALTHASAR-2'].connection = 'openai-compatible';
    configs['BALTHASAR-2'].model = 'judge-model';
    const subject = '启动 NERV 总部自爆程序';
    const created = await engine.createDecision({ subject, priority: 'normal' });
    expect(created.specialMotion).toBeUndefined();
    await engine.executeDecision(created.id);
    await vi.waitFor(async () => expect((await engine.getDecision(created.id)).status).toBe('completed'));
    expect(calls).toEqual([
      `judge BALTHASAR-2 judge-model ${subject}`,
      'vote MELCHIOR-1 true', 'vote BALTHASAR-2 true', 'vote CASPER-3 true'
    ]);
    expect(await engine.getDecision(created.id)).toMatchObject({ specialMotion: true, specialMotionReason: '涉及总部自爆', verdict: 'rejected' });
    expect((await engine.getEvents(created.id)).find((event) => event.kind === 'rule')?.message).toContain('涉及总部自爆');
  });

  it('rules an unclassified motion as an ordinary one when no node is connected to a model', async () => {
    const judgeMotion = vi.fn(async () => ({ specialMotion: true, reason: '' }));
    const { engine } = setup({ ...staggeredApprovals(0), judgeMotion });
    const created = await engine.createDecision({ subject: '启动 NERV 总部自爆程序', priority: 'normal' });
    await engine.executeDecision(created.id);
    await vi.waitFor(async () => expect((await engine.getDecision(created.id)).status).toBe('completed'));
    // A simulated connection has no model behind it and is never asked.
    expect(judgeMotion).not.toHaveBeenCalled();
    expect(await engine.getDecision(created.id)).toMatchObject({ specialMotion: false, verdict: 'approved' });
  });

  it('fails the motion when its rule cannot be judged, rather than ruling it as an ordinary one', async () => {
    const invoke = vi.fn(staggeredApprovals(0).invoke);
    const { engine, configs } = setup({
      ...staggeredApprovals(0),
      invoke,
      async judgeMotion() { throw new DecisionServiceError('模型请求失败：HTTP 500。', 'AGENT_HTTP_ERROR'); }
    });
    configs['MELCHIOR-1'].connection = 'local-compatible';
    const created = await engine.createDecision({ subject: '启动 NERV 总部自爆程序', priority: 'normal' });
    await engine.executeDecision(created.id);
    await vi.waitFor(async () => expect((await engine.getDecision(created.id)).status).toBe('failed'));
    expect(invoke).not.toHaveBeenCalled();
    const result = await engine.getDecision(created.id);
    expect(result.specialMotion).toBeUndefined();
    expect(result.failures?.['MELCHIOR-1']).toContain('HTTP 500');
  });

  it('takes the rule from the submitter without asking a model, and accepts only a boolean flag', async () => {
    const judgeMotion = vi.fn(async () => ({ specialMotion: true, reason: '' }));
    const { engine, configs } = setup({ ...staggeredApprovals(0), judgeMotion });
    configs['CASPER-3'].connection = 'openai-compatible';
    const forced = await engine.createDecision({ subject: '更新防御协议', priority: 'normal', specialMotion: true });
    const ordinary = await engine.createDecision({ subject: '启动 NERV 总部自爆程序', priority: 'normal', specialMotion: false });
    expect(forced.specialMotion).toBe(true);
    expect(ordinary.specialMotion).toBe(false);
    await engine.executeDecision(ordinary.id);
    await vi.waitFor(async () => expect((await engine.getDecision(ordinary.id)).status).toBe('completed'));
    expect(judgeMotion).not.toHaveBeenCalled();
    expect(await engine.getDecision(ordinary.id)).toMatchObject({ specialMotion: false });
    await expect(engine.createDecision({ ...request, specialMotion: 'yes' as never })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
  });
});
