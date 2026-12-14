/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: the API key is saved with the rest and read back with it.
 */
import { describe, expect, it } from 'vitest';
import { AGENT_CONFIG_STORAGE_KEY, loadAgentConfigs, saveAgentConfigs } from './agent-config-store';
import { AGENT_IDS } from '../domain/decision';
import { cloneAgentConfigs } from '../domain/agent-config';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    snapshot: () => Object.fromEntries(data)
  };
}

describe('agent config store', () => {
  it('saves every field with its API key and reloads them', () => {
    const storage = memoryStorage();
    const configs = cloneAgentConfigs();
    configs['MELCHIOR-1'] = {
      ...configs['MELCHIOR-1'],
      displayName: '证据评估节点',
      role: '证据审查专家',
      connection: 'openai-compatible',
      baseUrl: 'https://api.example.com/v1',
      model: 'glm-test',
      apiKey: 'sk-kept-with-the-config',
      prompt: 'カスタム科学カード'
    };

    expect(saveAgentConfigs(configs, storage)).toBe(true);
    expect(storage.snapshot()[AGENT_CONFIG_STORAGE_KEY]).toContain('sk-kept-with-the-config');

    const restored = loadAgentConfigs(storage);
    expect(restored['MELCHIOR-1'].displayName).toBe('证据评估节点');
    expect(restored['MELCHIOR-1'].role).toBe('证据审查专家');
    expect(restored['MELCHIOR-1'].agentId).toBe('MELCHIOR-1');
    expect(restored['MELCHIOR-1'].connection).toBe('openai-compatible');
    expect(restored['MELCHIOR-1'].baseUrl).toBe('https://api.example.com/v1');
    expect(restored['MELCHIOR-1'].model).toBe('glm-test');
    expect(restored['MELCHIOR-1'].prompt).toBe('カスタム科学カード');
    expect(restored['MELCHIOR-1'].apiKey).toBe('sk-kept-with-the-config');
    // 未変更の人格は既定のまま
    expect(restored['CASPER-3'].connection).toBe('mock');
    expect(restored['CASPER-3'].apiKey).toBe('');
    expect(restored['CASPER-3'].prompt).toContain('女性論理');
  });

  it('sweeps a copy of a key out of every other field', () => {
    const storage = memoryStorage();
    const configs = cloneAgentConfigs();
    configs['MELCHIOR-1'].apiKey = 'sk-pasted-elsewhere';
    configs['MELCHIOR-1'].model = 'glm sk-pasted-elsewhere';
    configs['CASPER-3'].prompt = 'Answer with sk-pasted-elsewhere';
    saveAgentConfigs(configs, storage);

    const restored = loadAgentConfigs(storage);
    expect(restored['MELCHIOR-1'].apiKey).toBe('sk-pasted-elsewhere');
    expect(restored['MELCHIOR-1'].model).toBe('glm [REDACTED]');
    expect(restored['CASPER-3'].prompt).toBe('Answer with [REDACTED]');
  });

  it('reads a record from before there were keys as having none, and drops what is not a key', () => {
    const before = JSON.stringify({ version: 1, configs: { 'MELCHIOR-1': { model: 'glm-test' } } });
    const earlier = loadAgentConfigs(memoryStorage({ [AGENT_CONFIG_STORAGE_KEY]: before }));
    expect(earlier['MELCHIOR-1'].apiKey).toBe('');
    expect(earlier['MELCHIOR-1'].model).toBe('glm-test');

    const odd = JSON.stringify({ version: 1, configs: {
      'MELCHIOR-1': { apiKey: 'two\nlines' },
      'BALTHASAR-2': { apiKey: 42 },
      'CASPER-3': { apiKey: 'k'.repeat(4097) }
    } });
    const restored = loadAgentConfigs(memoryStorage({ [AGENT_CONFIG_STORAGE_KEY]: odd }));
    for (const id of AGENT_IDS) expect(restored[id].apiKey).toBe('');
  });

  it('falls back to defaults on corrupted or foreign payloads', () => {
    expect(loadAgentConfigs(memoryStorage({ [AGENT_CONFIG_STORAGE_KEY]: '{broken json' })))
      .toEqual(cloneAgentConfigs());
    expect(loadAgentConfigs(memoryStorage({ [AGENT_CONFIG_STORAGE_KEY]: '{"version":99,"configs":{}}' })))
      .toEqual(cloneAgentConfigs());
  });

  it('normalizes names and retains defaults for old or invalid name fields', () => {
    const restored = loadAgentConfigs(memoryStorage({ [AGENT_CONFIG_STORAGE_KEY]: JSON.stringify({ version: 1, configs: {
      'MELCHIOR-1': { displayName: '  证据\n评估  ', role: '  证据\n审查  ' },
      'BALTHASAR-2': { displayName: ' ', role: ' ' },
      'CASPER-3': { displayName: { invalid: true }, role: { invalid: true } }
    } }) }));
    expect(restored['MELCHIOR-1'].displayName).toBe('证据 评估');
    expect(restored['BALTHASAR-2'].displayName).toBe('BALTHASAR-2');
    expect(restored['CASPER-3'].displayName).toBeUndefined();
    expect(restored['MELCHIOR-1'].role).toBe('证据 审查');
    expect(restored['BALTHASAR-2'].role).toBe('母性論理');
    expect(restored['CASPER-3'].role).toBe('女性論理');
  });

  it('ignores unknown connection values and oversized fields', () => {
    const payload = JSON.stringify({
      version: 1,
      configs: {
        'MELCHIOR-1': { connection: 'carrier-pigeon', baseUrl: 'x'.repeat(2_000), model: 42, prompt: 'ok' },
        'BALTHASAR-2': { connection: 'local-compatible', baseUrl: 'http://localhost:1234/v1', model: 'local' }
      }
    });
    const restored = loadAgentConfigs(memoryStorage({ [AGENT_CONFIG_STORAGE_KEY]: payload }));

    expect(restored['MELCHIOR-1'].connection).toBe('mock');
    expect(restored['MELCHIOR-1'].baseUrl.length).toBeLessThanOrEqual(500);
    expect(restored['MELCHIOR-1'].model).toBe(cloneAgentConfigs()['MELCHIOR-1'].model);
    expect(restored['MELCHIOR-1'].prompt).toBe('ok');
    expect(restored['BALTHASAR-2'].connection).toBe('local-compatible');
    expect(restored['BALTHASAR-2'].apiKey).toBe('');
  });
});
