/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: the API key of a node is kept with the rest of its settings.
 */
import { AGENT_IDS, type AgentId } from '../domain/decision';
import {
  cloneAgentConfigs,
  agentDisplayName,
  agentRole,
  MAX_AGENT_ROLE_LENGTH,
  MAX_AGENT_NAME_LENGTH,
  serializeAgentConfigsForStorage,
  type AgentConfigMap,
  type AgentConnectionMode
} from '../domain/agent-config';

export const AGENT_CONFIG_STORAGE_KEY = 'magi-nerv:agent-configs:v1';
const MAX_FIELD_LENGTHS: Record<'baseUrl' | 'model' | 'prompt' | 'apiKey', number> = {
  baseUrl: 500,
  model: 200,
  prompt: 12_000,
  // The most a provider is asked for; a longer one is refused when the request is made, so it is not a key.
  apiKey: 4096
};

const connectionModes: AgentConnectionMode[] = ['mock', 'openai-compatible', 'local-compatible'];

interface ConfigStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStorage(): ConfigStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function clamp(text: unknown, maxLength: number): string | null {
  if (typeof text !== 'string') return null;
  return text.slice(0, maxLength);
}

type PersistedConfig = Partial<Pick<AgentConfigMap[AgentId], 'displayName' | 'role' | 'connection' | 'baseUrl' | 'model' | 'apiKey' | 'prompt'>>;

function readPersistedConfig(value: unknown): PersistedConfig {
  if (!value || typeof value !== 'object') return {};
  const candidate = value as Record<string, unknown>;

  const persisted: PersistedConfig = {};
  const role = clamp(candidate.role, MAX_AGENT_ROLE_LENGTH);
  if (role !== null) persisted.role = role;
  if (typeof candidate.displayName === 'string') {
    persisted.displayName = Array.from(candidate.displayName).slice(0, MAX_AGENT_NAME_LENGTH).join('');
  }
  if (connectionModes.includes(candidate.connection as AgentConnectionMode)) {
    persisted.connection = candidate.connection as AgentConnectionMode;
  }
  const baseUrl = clamp(candidate.baseUrl, MAX_FIELD_LENGTHS.baseUrl);
  if (baseUrl !== null) persisted.baseUrl = baseUrl;
  const model = clamp(candidate.model, MAX_FIELD_LENGTHS.model);
  if (model !== null) persisted.model = model;
  // A key that is too long or has a line break in it would be refused when the request is made.
  if (typeof candidate.apiKey === 'string' && candidate.apiKey.length <= MAX_FIELD_LENGTHS.apiKey && !/[\r\n]/.test(candidate.apiKey)) {
    persisted.apiKey = candidate.apiKey;
  }
  const prompt = clamp(candidate.prompt, MAX_FIELD_LENGTHS.prompt);
  if (prompt !== null) persisted.prompt = prompt;
  return persisted;
}

/**
 * ノード設定を読み戻す。API キーは入力されたまま保存されていて、ここで一緒に読み戻る。
 * キーが保存されるようになる前の記録にはそれがなく、読み戻すと空になる。
 */
export function loadAgentConfigs(storage: ConfigStorage | null = browserStorage()): AgentConfigMap {
  const configs = cloneAgentConfigs();
  if (!storage) return configs;

  try {
    const raw = storage.getItem(AGENT_CONFIG_STORAGE_KEY);
    if (!raw) return configs;
    const parsed = JSON.parse(raw) as { version?: number; configs?: Record<string, unknown> };
    if (parsed.version !== 1 || !parsed.configs) return configs;

    for (const agentId of AGENT_IDS) {
      const persisted = readPersistedConfig(parsed.configs[agentId]);
      if (!persisted) continue;
      configs[agentId] = {
        ...configs[agentId],
        ...persisted,
        role: agentRole({ role: persisted.role ?? configs[agentId].role }, agentId),
        ...(persisted.displayName !== undefined ? { displayName: agentDisplayName(persisted, agentId) } : {}),
        // 哨兵値が壊れた保存に混入した場合は既定へ戻す
        baseUrl: persisted.baseUrl ?? (persisted.connection && persisted.connection !== 'mock'
          ? ''
          : configs[agentId].baseUrl),
        apiKey: persisted.apiKey ?? ''
      };
    }
    return configs;
  } catch {
    return configs;
  }
}

export function saveAgentConfigs(configs: AgentConfigMap, storage: ConfigStorage | null = browserStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(AGENT_CONFIG_STORAGE_KEY, serializeAgentConfigsForStorage(configs));
    return true;
  } catch {
    return false;
  }
}
