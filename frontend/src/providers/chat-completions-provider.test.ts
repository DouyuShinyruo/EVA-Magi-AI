/* Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Modified by DouyuShinyruo in 2026-12: the model is told when a motion needs every vote, judges the rule of a motion,
 * and is offered JSON mode when the endpoint supports it. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatCompletionsProvider, toChatCompletionsUrl } from './chat-completions-provider';
import { cloneAgentConfigs } from '../domain/agent-config';
import { parseAgentVote } from './model-answer';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const config = { ...cloneAgentConfigs()['MELCHIOR-1'], connection: 'openai-compatible' as const,
  baseUrl: 'https://example.com/v1', model: 'test-model', apiKey: 'test-secret' };
const request = { subject: 'test', priority: 'normal' as const };
describe('strict chat completions adapter', () => {
  it.each(['I do not approve this', '否决', '{"vote":"approve"}', '{"vote":"拒绝","reason":"no"}', '{"vote":"approve","reason":""}'])('rejects ambiguous result %s', text => {
    expect(() => parseAgentVote(text)).toThrow();
  });
  it('accepts exact votes, fenced JSON and long reasons', () => {
    expect(parseAgentVote('```json\n{"vote":"abstain","reason":"uncertain"}\n```').vote).toBe('abstain');
    expect(parseAgentVote(JSON.stringify({ vote: 'reject', reason: 'x'.repeat(8000) })).response).toHaveLength(8000);
  });
  it.each(['http://example.com', 'https://user:pass@example.com', 'https://example.com?key=secret', 'https://example.com/#key'])('rejects unsafe endpoint %s', url => {
    expect(() => toChatCompletionsUrl(url)).toThrow();
  });
  it('supports origin, version prefix, complete endpoint and local development', () => {
    expect(toChatCompletionsUrl('https://example.com')).toBe('https://example.com/v1/chat/completions');
    expect(toChatCompletionsUrl('https://example.com/v1/chat/completions/')).toBe('https://example.com/v1/chat/completions');
    expect(toChatCompletionsUrl('http://localhost:1234/v1')).toBe('http://localhost:1234/v1/chat/completions');
  });
  it('does not expose HTTP error bodies containing keys', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('test-secret raw error', { status: 401 })));
    await expect(new ChatCompletionsProvider().invoke(config, request, new AbortController().signal)).rejects.toMatchObject({ code: 'AGENT_HTTP_ERROR', status: 401 });
  });
  it('does not send a pre-canceled request', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
    const controller = new AbortController(); controller.abort();
    await expect(new ChatCompletionsProvider().invoke(config, request, controller.signal)).rejects.toMatchObject({ code: 'REQUEST_ABORTED' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('sends the key only in authorization and parses the response', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '{"vote":"reject","reason":"actual response"}' } }] })));
    vi.stubGlobal('fetch', fetch);
    expect(await new ChatCompletionsProvider().invoke(config, request, new AbortController().signal)).toEqual({ vote: 'reject', response: 'actual response' });
    const [url, init] = fetch.mock.calls[0];
    expect(url).not.toContain(config.apiKey);
    expect(init.body).not.toContain(config.apiKey);
    expect(init.headers.Authorization).toBe('Bearer test-secret');
    expect(init.redirect).toBe('error');
    const messages = JSON.parse(init.body).messages;
    expect(messages[0].content.startsWith(`${config.prompt.trim()}\n\n`)).toBe(true);
    expect(messages[0].content).not.toContain('剧情推演规则：');
    expect(messages[1]).toEqual({ role: 'user', content: '议题：test' });
  });
  it.each(['low', 'normal', 'critical'] as const)('sends only the original subject regardless of legacy priority %s', async priority => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '{"vote":"abstain","reason":"uncertain"}' } }] })));
    vi.stubGlobal('fetch', fetch);
    const subject = '保留引用“优先级：最高”。\nOriginal prompt / 日本語';
    const nodeConfig = { ...config, prompt: '  自定义角色 Prompt  ', sharedBackground: '  用户设定书 / original background  ' };
    await new ChatCompletionsProvider().invoke(nodeConfig, { subject, priority }, new AbortController().signal);
    const messages = JSON.parse(fetch.mock.calls[0][1].body).messages;
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe('system');
    expect(messages[0].content.startsWith('共同背景：\n用户设定书 / original background\n\n节点角色：\n自定义角色 Prompt\n\n')).toBe(true);
    expect(messages[0].content).toContain('"vote":"approve|reject|abstain"');
    expect(messages[0].content).toContain('reason 使用议题的语言');
    expect(messages[0].content).not.toContain('剧情推演规则：');
    expect(messages[1]).toEqual({ role: 'user', content: `议题：${subject}` });
  });
  it('tells the model when a motion needs every vote, without touching the subject', async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"vote":"abstain","reason":"uncertain"}' } }] })));
    vi.stubGlobal('fetch', fetch);
    const subject = '是否启动 NERV 总部自爆程序';
    const provider = new ChatCompletionsProvider();
    await provider.invoke(config, { ...request, subject, specialMotion: true }, new AbortController().signal);
    await provider.invoke(config, { ...request, subject }, new AbortController().signal);
    const [special, ordinary] = fetch.mock.calls.map(([, init]) => JSON.parse(init.body).messages as { role: string; content: string }[]);
    expect(special).toHaveLength(2);
    expect(special[0].content).toContain('特别议案');
    expect(special[0].content).toContain('全票赞成');
    expect(special[0].content).toContain('"vote":"approve|reject|abstain"');
    expect(special[1]).toEqual({ role: 'user', content: `议题：${subject}` });
    expect(ordinary[0].content).not.toContain('特别议案');
    expect(ordinary[1]).toEqual({ role: 'user', content: `议题：${subject}` });
  });
  it.each(['虚构世界设定 / fictional setting', '现实世界资料 / real-world context'])('does not inject story rules into custom prompts with %s', async background => {
    const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"vote":"reject","reason":"剧情内的人格判断"}' } }] })));
    vi.stubGlobal('fetch', fetch);
    const sharedBackground = background;
    const subject = '在设定书的 EoE 情境下，是否执行律子提出的总部自爆决议？';
    for (const node of Object.values(cloneAgentConfigs())) {
      const prompt = `${node.agentId} 的自定义人格，不覆盖原文。`;
      await new ChatCompletionsProvider().invoke({ ...config, agentId: node.agentId, prompt, sharedBackground }, { ...request, subject }, new AbortController().signal);
      const messages = JSON.parse(fetch.mock.calls.at(-1)![1].body).messages;
      expect(messages[0].content).toContain(`共同背景：\n${sharedBackground}\n\n节点角色：\n${prompt}`);
      expect(messages[0].content).not.toContain('剧情推演规则：');
      expect(messages[0].content).not.toContain('以给定世界规则、当前剧情阶段、角色已知信息、人格动机与人物关系为依据');
      expect(messages[0].content).toContain('"vote":"approve|reject|abstain"');
      expect(messages[1]).toEqual({ role: 'user', content: `议题：${subject}` });
    }
  });
  it('times out stalled requests without retaining timers', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    })));
    const promise = new ChatCompletionsProvider(10).invoke(config, request, new AbortController().signal);
    const assertion = expect(promise).rejects.toMatchObject({ code: 'REQUEST_TIMEOUT' });
    await vi.advanceTimersByTimeAsync(11); await assertion;
    expect(vi.getTimerCount()).toBe(0);
  });

  const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }));
  const sentBodies = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map((call) => JSON.parse(call[1].body));

  describe('JSON mode and the rule of a motion', () => {
    it('asks for JSON on votes and on the judgement of a motion, but not on the connection test', async () => {
      const fetch = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => answer(
        JSON.parse(String(init.body)).messages[0].content.startsWith('你是 NERV MAGI') ? '{"special":false}' : '{"vote":"approve","reason":"ok"}'));
      vi.stubGlobal('fetch', fetch);
      const provider = new ChatCompletionsProvider();
      await provider.invoke(config, request, new AbortController().signal);
      expect(await provider.judgeMotion(config, request, new AbortController().signal)).toEqual({ specialMotion: false, reason: '' });
      await provider.testConnection(config, new AbortController().signal);
      const bodies = sentBodies(fetch);
      expect(bodies.map((body) => body.response_format)).toEqual([{ type: 'json_object' }, { type: 'json_object' }, undefined]);
      // The judgement is one short exchange of its own, without a persona and without streaming.
      expect(bodies[1].stream).toBe(false);
      expect(bodies[1].messages[0].role).toBe('system');
      expect(bodies[1].messages[0].content).toContain('特别议案');
      expect(bodies[1].messages[0].content).toContain('普通议案');
      expect(bodies[1].messages[0].content).not.toContain(config.prompt.trim());
      expect(bodies[1].messages[1]).toEqual({ role: 'user', content: '议题：test' });
    });

    it('reads the judgement with the same tolerance as a vote', async () => {
      const fetch = vi.fn().mockImplementation(async () => answer('判断：```json\n{"special": true, "reason": "涉及总部自爆"}\n```'));
      vi.stubGlobal('fetch', fetch);
      expect(await new ChatCompletionsProvider().judgeMotion(config, request, new AbortController().signal))
        .toEqual({ specialMotion: true, reason: '涉及总部自爆' });
    });

    it('fails the judgement when the model gives no readable answer', async () => {
      vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => answer('{"vote":"approve","reason":"ok"}')));
      await expect(new ChatCompletionsProvider().judgeMotion(config, request, new AbortController().signal))
        .rejects.toMatchObject({ code: 'INVALID_AGENT_RESULT' });
    });

    it('asks again without JSON mode when the endpoint refuses the parameter, and remembers that endpoint', async () => {
      const fetch = vi.fn()
        .mockImplementationOnce(async () => new Response('unknown parameter', { status: 400 }))
        .mockImplementation(async () => answer('{"vote":"approve","reason":"ok"}'));
      vi.stubGlobal('fetch', fetch);
      const provider = new ChatCompletionsProvider();
      expect(await provider.invoke(config, request, new AbortController().signal)).toEqual({ vote: 'approve', response: 'ok' });
      await provider.invoke({ ...config, baseUrl: 'https://example.com/v1/' }, request, new AbortController().signal);
      expect(fetch).toHaveBeenCalledTimes(3);
      expect(sentBodies(fetch).map((body) => body.response_format)).toEqual([{ type: 'json_object' }, undefined, undefined]);
    });

    it('asks again without JSON mode when the endpoint takes the parameter but answers nothing usable', async () => {
      const fetch = vi.fn()
        .mockImplementationOnce(async () => answer(''))
        .mockImplementation(async () => answer('{"vote":"reject","reason":"可行"}'));
      vi.stubGlobal('fetch', fetch);
      expect(await new ChatCompletionsProvider().invoke(config, request, new AbortController().signal)).toEqual({ vote: 'reject', response: '可行' });
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(sentBodies(fetch).map((body) => body.response_format)).toEqual([{ type: 'json_object' }, undefined]);
    });

    it('reports a refusal that is not about JSON mode as usual', async () => {
      const fetch = vi.fn().mockImplementation(async () => new Response('bad model', { status: 400 }));
      vi.stubGlobal('fetch', fetch);
      await expect(new ChatCompletionsProvider().invoke(config, request, new AbortController().signal))
        .rejects.toMatchObject({ code: 'AGENT_HTTP_ERROR', status: 400 });
      // One attempt with the parameter and one without it; no more.
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('sends the subject as given on a judgement, and the key only in authorization', async () => {
      const fetch = vi.fn().mockImplementation(async () => answer('{"special":false}'));
      vi.stubGlobal('fetch', fetch);
      await new ChatCompletionsProvider().judgeMotion(config, { ...request, subject: `关于 ${config.apiKey} 的议题` }, new AbortController().signal);
      const [url, init] = fetch.mock.calls[0];
      expect(url).not.toContain(config.apiKey);
      expect(init.headers.Authorization).toBe('Bearer test-secret');
      expect(JSON.parse(init.body).messages[1].content).toBe(`议题：关于 ${config.apiKey} 的议题`);
    });
  });
});
