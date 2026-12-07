/* Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Modified by DouyuShinyruo in 2026-12: the model is told when a motion needs every vote, JSON mode is offered to
 * endpoints that support it, and the model judges the rule of a motion before the nodes vote. */
import type { AgentProvider, MotionJudgement, ProviderResult } from '../application/agent-provider';
import { throwIfAborted } from '../application/abort';
import { DecisionServiceError } from '../application/decision-service';
import type { AgentRuntimeConfig } from '../domain/agent-config';
import type { DecisionRequest } from '../domain/decision';
import { parseAgentVote, readAgentVote, readMotionJudgement } from './model-answer';
import { readChatCompletionStream } from './chat-completions-stream';

const MAX_BODY_BYTES = 256_000;
const VOTE_RESPONSE_INSTRUCTIONS = '只返回一个 JSON 对象：{"vote":"approve|reject|abstain","reason":"面向用户的结论、理由、风险和建议"}。vote 必须是其中一个英文枚举。reason 使用议题的语言，不超过 150 字，不输出隐藏思考过程。';
/** A model that knows one rejection overrules the motion weighs the risk more carefully. */
const SPECIAL_MOTION_INSTRUCTION = '本议题为特别议案：需要三个节点全票赞成方可通过，任何一票否决即告否决。请比平时更审慎地权衡风险与代价。';
/** The series gives one rule: an order such as the self-destruct of NERV needs every Magi to agree. */
const MOTION_JUDGE_INSTRUCTIONS = [
  '你是 NERV MAGI 系统的议题分类器，只判断下述议题属于「特别议案」还是「普通议案」，不替任何人格投票。',
  '特别议案：不可逆的重大行动，不以行动是破坏还是建设来区分，例如启动或批准总部自爆、摧毁或放弃 MAGI 与 NERV、以牺牲人员生命为代价的行动、永久移交 MAGI 或 NERV 的最终决定权、启动无法中止的计划，以及决定组织存亡的事项。',
  '普通议案：其余事务，包括日常管理、防御与救援行动、研究、预算与人事。措辞紧急不等于特别议案；阻止或取消上述行动的议题也属于普通议案。',
  '只返回一个 JSON 对象：{"special":true,"reason":"一句话说明判断依据"}。special 为布尔值，true 表示特别议案。reason 使用议题的语言，不输出隐藏思考过程。'
].join('\n');

type ChatMessage = { role: 'system' | 'user'; content: string };

function buildDecisionMessages(config: Pick<AgentRuntimeConfig, 'prompt' | 'sharedBackground'>, request: DecisionRequest): ChatMessage[] {
  const background = config.sharedBackground?.trim();
  const rolePrompt = config.prompt.trim();
  const context = background ? `共同背景：\n${background}\n\n节点角色：\n${rolePrompt}` : rolePrompt;
  // The subject reaches the model verbatim; rules of procedure belong to the system prompt.
  const instructions = request.specialMotion
    ? `${VOTE_RESPONSE_INSTRUCTIONS}\n\n${SPECIAL_MOTION_INSTRUCTION}`
    : VOTE_RESPONSE_INSTRUCTIONS;
  return [
    { role: 'system', content: `${context}\n\n${instructions}` },
    { role: 'user', content: `议题：${request.subject}` }
  ];
}

function invalidResult(message = '模型未返回有效的 JSON 投票和答复，请检查模型及角色 Prompt。'): DecisionServiceError {
  return new DecisionServiceError(message, 'INVALID_AGENT_RESULT');
}

export function toChatCompletionsUrl(baseUrl: string): string {
  let url: URL;
  try { url = new URL(baseUrl.trim()); } catch {
    throw new DecisionServiceError('请填写有效的 API BASE URL。', 'AGENT_CONFIG_INVALID');
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))
    || url.username || url.password || url.search || url.hash) {
    throw new DecisionServiceError('API 地址须使用 HTTPS，本机 localhost 可使用 HTTP；地址不能包含账号、查询参数或片段。', 'AGENT_CONFIG_INVALID');
  }
  const pathname = url.pathname.replace(/\/+$/, '');
  url.pathname = pathname.endsWith('/chat/completions') ? pathname
    : `${pathname || '/v1'}/chat/completions`;
  return url.href;
}

export function validateAgentConfig(config: AgentRuntimeConfig): void {
  if (config.connection === 'mock') return;
  if (config.baseUrl.trim().length > 500) {
    throw new DecisionServiceError('API BASE URL 不能超过 500 个字符。', 'AGENT_CONFIG_INVALID');
  }
  toChatCompletionsUrl(config.baseUrl);
  if (!config.model.trim() || config.model.length > 200 || !config.prompt.trim() || config.prompt.length > 12_000) {
    throw new DecisionServiceError('请填写 MODEL 和角色 Prompt（分别不超过 200、12000 字符）。', 'AGENT_CONFIG_INVALID');
  }
  if (/[\r\n]/.test(config.apiKey) || config.apiKey.length > 4096) {
    throw new DecisionServiceError('API Key 格式不正确。', 'AGENT_CONFIG_INVALID');
  }
}

async function readPayload(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw invalidResult();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new DecisionServiceError('模型响应超过允许大小。', 'AGENT_RESPONSE_TOO_LARGE');
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    text += decoder.decode();
  } finally { reader.releaseLock(); }
  try { return JSON.parse(text); } catch { throw invalidResult(); }
}

/** The answer text of a completion. A few gateways return it as a list of text parts. */
function answerText(payload: unknown): unknown {
  const content = (payload as { choices?: { message?: { content?: unknown } }[] } | null)?.choices?.[0]?.message?.content;
  if (!Array.isArray(content)) return content;
  return content.map((part) => (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string'
    ? (part as { text: string }).text : '')).join('');
}

/** Means that an endpoint did not really support JSON mode, so the call is made again without it. */
class JsonModeRefused extends Error {}

interface ExchangeOptions {
  stream: boolean;
  /** The connection test has no prompt of its own and asks for no JSON. */
  plain?: boolean;
  /** What makes an answer usable. An answer that fails it is asked for again without JSON mode. */
  accept?: (content: string) => boolean;
  onProgress?: (response: string) => void;
}

export class ChatCompletionsProvider implements AgentProvider {
  /** Endpoints that refused or mishandled JSON mode, so that it is not offered to them again. */
  private readonly jsonModeRefused = new Set<string>();

  constructor(private readonly timeoutMs = 90_000) {}
  validate = validateAgentConfig;

  async invoke(config: AgentRuntimeConfig, request: DecisionRequest, signal: AbortSignal,
    onProgress?: (response: string) => void): Promise<ProviderResult> {
    const content = await this.exchange(config, buildDecisionMessages(config, request), signal, {
      stream: true, accept: (answer) => readAgentVote(answer) !== null, onProgress
    });
    return parseAgentVote(content);
  }

  async judgeMotion(config: AgentRuntimeConfig, request: DecisionRequest, signal: AbortSignal): Promise<MotionJudgement> {
    const content = await this.exchange(config, [
      { role: 'system', content: MOTION_JUDGE_INSTRUCTIONS },
      { role: 'user', content: `议题：${request.subject}` }
    ], signal, { stream: false, accept: (answer) => readMotionJudgement(answer) !== null });
    const judgement = readMotionJudgement(content);
    if (!judgement) throw invalidResult('模型未返回有效的议题类型判断，请检查模型及服务状态。');
    return judgement;
  }

  async testConnection(config: AgentRuntimeConfig, signal: AbortSignal): Promise<void> {
    if (config.connection === 'mock') throw new DecisionServiceError('模擬回線不能验证真实 AI 接入，请先选择真实连接方式。', 'AGENT_CONFIG_INVALID');
    await this.exchange(config, [{ role: 'user', content: 'Connection test. Reply only OK.' }], signal, { stream: false, plain: true });
  }

  /** One conversation turn, asked for again without JSON mode when the endpoint turns out not to support it. */
  private async exchange(config: AgentRuntimeConfig, messages: ChatMessage[], signal: AbortSignal, options: ExchangeOptions): Promise<string> {
    throwIfAborted(signal);
    this.validate(options.plain ? { ...config, prompt: 'Connection test' } : config);
    const url = toChatCompletionsUrl(config.baseUrl);
    const jsonMode = !options.plain && !!options.accept && !this.jsonModeRefused.has(url);
    const controller = new AbortController();
    const forwardAbort = () => controller.abort();
    signal.addEventListener('abort', forwardAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      try {
        const content = await this.request(url, config, messages, controller.signal, { ...options, jsonMode });
        // An endpoint may accept the parameter and still answer with nothing usable. Do not offer it again.
        if (jsonMode && options.accept && !options.accept(content)) throw new JsonModeRefused();
        return content;
      } catch (error) {
        const refused = error instanceof JsonModeRefused
          || (jsonMode && error instanceof DecisionServiceError && error.code === 'INVALID_AGENT_RESULT');
        if (!refused) throw error;
        this.jsonModeRefused.add(url);
        return await this.request(url, config, messages, controller.signal, { ...options, jsonMode: false });
      }
    } catch (error) {
      throwIfAborted(signal);
      if (controller.signal.aborted) throw new DecisionServiceError('模型响应超时，请稍后重新提交。', 'REQUEST_TIMEOUT');
      if (error instanceof DecisionServiceError) throw error;
      throw new DecisionServiceError('无法连接模型服务。请检查地址、网络及服务的 CORS 设置。', 'AGENT_NETWORK_UNAVAILABLE');
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', forwardAbort);
    }
  }

  private async request(url: string, config: AgentRuntimeConfig, messages: ChatMessage[], signal: AbortSignal,
    options: ExchangeOptions & { jsonMode: boolean }): Promise<string> {
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(config.apiKey.trim()
        ? { Authorization: `Bearer ${config.apiKey.trim()}` } : {}) },
      body: JSON.stringify({
        model: config.model.trim(),
        stream: options.stream,
        messages,
        // Most OpenAI-compatible services take it; the ones that do not are remembered per endpoint.
        ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {})
      }),
      signal
    });
    if (!response.ok) {
      // Provider error bodies can echo credentials. Never read or store them.
      await response.body?.cancel();
      if (options.jsonMode && (response.status === 400 || response.status === 422)) throw new JsonModeRefused();
      const hint = response.status === 401 || response.status === 403 ? '请检查 API Key 和权限。'
        : response.status === 429 ? '额度不足或请求过于频繁，请稍后重试。'
        : '请检查接口地址、模型名称和服务状态。';
      throw new DecisionServiceError(`模型请求失败：HTTP ${response.status}。${hint}`, 'AGENT_HTTP_ERROR', { status: response.status });
    }
    const streamed = response.headers.get('content-type')?.toLowerCase().includes('text/event-stream');
    const content = streamed
      ? await readChatCompletionStream(response, signal, options.onProgress)
      : answerText(await readPayload(response));
    throwIfAborted(signal);
    if (typeof content !== 'string' || !content.trim()) throw invalidResult();
    return content;
  }
}
