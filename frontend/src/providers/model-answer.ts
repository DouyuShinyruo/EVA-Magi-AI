/* Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html */
import type { MotionJudgement, ProviderResult } from '../application/agent-provider';
import { DecisionServiceError } from '../application/decision-service';
import type { Vote } from '../domain/decision';

export const MAX_REASON_LENGTH = 32_000;
/** At most this many objects of one answer are examined. */
const MAX_CANDIDATES = 64;
/** The names a vote may go by, the most likely first. */
const VOTE_KEYS = ['vote', 'decision', 'verdict', 'choice', 'result', 'stand'];
/** The names a reason may go by. Hidden reasoning is not a reason and has no place here. */
export const REASON_KEYS = ['reason', '理由', 'response', 'explanation', 'rationale', 'analysis'];
const SPECIAL_KEYS = ['special', 'specialMotion', 'isSpecial', 'unanimous', 'requireUnanimity', '特别议案'];
/** English spellings that can mean one vote and nothing else. A Map, so that no inherited name can pose as one. */
const VOTES = new Map<string, Exclude<Vote, 'pending'>>([
  ['approve', 'approve'], ['approved', 'approve'], ['reject', 'reject'], ['rejected', 'reject'],
  ['abstain', 'abstain'], ['abstained', 'abstain'], ['abstention', 'abstain']
]);
const FLAGS = new Map<string, boolean>([
  ['true', true], ['yes', true], ['special', true], ['false', false], ['no', false], ['ordinary', false]
]);

type Fields = Record<string, unknown>;
type Reader<T> = (fields: Fields) => T | null;

/** Field names are compared loosely: case, spaces, underscores and hyphens do not matter. */
const spelled = (key: string) => key.toLowerCase().replace(/[_\-\s]/g, '');

function field(fields: Fields, names: readonly string[]): unknown {
  for (const name of names) {
    const entry = Object.entries(fields).find(([key]) => spelled(key) === spelled(name));
    if (entry) return entry[1];
  }
  return undefined;
}

/** A reasoning model may weigh other examples inside its thinking. Only the answer after it counts. */
const withoutThinking = (content: string) => content.replace(/<think\b[^>]*>[\s\S]*?<\/think\s*>/gi, '');

/** The index of the brace that closes the one at `start`, or -1 when nothing closes it. */
function closingBrace(text: string, start: number): number {
  let depth = 0;
  let quoted = false;
  for (let index = start; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '\\') index += 1;
      else if (character === '"') quoted = false;
      continue;
    }
    if (character === '"') quoted = true;
    else if (character === '{' || character === '[') depth += 1;
    else if (character === '}' || character === ']') {
      depth -= 1;
      if (depth === 0) return character === '}' ? index : -1;
    }
  }
  return -1;
}

/**
 * Repair the usual slips of a model that writes JSON by hand: bare keys,
 * single quotes, trailing commas, Python literals and raw line breaks inside
 * strings. Nothing is guessed, and nothing is completed: an object that was
 * cut off is left alone, because a vote that was not fully delivered is not a vote.
 */
function repairJson(text: string): string {
  let out = '';
  /** The last character written that is not whitespace, to tell a key from a value. */
  let last = '';
  const write = (piece: string) => {
    out += piece;
    for (let index = piece.length - 1; index >= 0; index -= 1) {
      if (!/\s/.test(piece[index])) {
        last = piece[index];
        break;
      }
    }
  };
  let quote: '"' | "'" | null = null;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quote) {
      if (character === '\\' && index + 1 < text.length) {
        const escaped = text[index + 1];
        // An escaped single quote is an escape inside single quotes and a slip inside double ones.
        write(escaped === "'" ? "'" : character + escaped);
        index += 1;
      } else if (character === quote) {
        write('"');
        quote = null;
      } else if (character === '"') write('\\"');
      else if (character === '\n') write('\\n');
      else if (character === '\r') write('\\r');
      else if (character === '\t') write('\\t');
      else if (character < ' ') write(`\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`);
      else write(character);
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      write('"');
      continue;
    }
    const literal = /^(?:True|False|None)\b/.exec(text.slice(index, index + 6));
    if (literal) {
      write(literal[0] === 'True' ? 'true' : literal[0] === 'False' ? 'false' : 'null');
      index += literal[0].length - 1;
      continue;
    }
    if (character === ',' && /^\s*[}\]]/.test(text.slice(index + 1, index + 64))) continue;
    if ((last === '{' || last === ',') && character !== '}' && character !== ']' && !/\s/.test(character)) {
      const rest = text.slice(index);
      const stop = rest.search(/[:{}\[\],]/);
      if (stop > 0 && rest[stop] === ':') {
        write(JSON.stringify(rest.slice(0, stop).trim()));
        index += stop - 1;
        continue;
      }
    }
    write(character);
  }
  return out;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    try {
      return JSON.parse(repairJson(text));
    } catch {
      return undefined;
    }
  }
}

/** A model may hand over its JSON quoted as a string. Unwrap that, twice at most. */
function unwrap(value: unknown): Fields | null {
  for (let depth = 0; depth < 3 && typeof value === 'string'; depth += 1) {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Fields) : null;
}

/** Take the first value that `read` can use from the JSON objects of a model's answer. */
function readAnswer<T>(content: string, read: Reader<T>): T | null {
  const text = withoutThinking(content);
  const whole = unwrap(parseJson(text.trim()));
  if (whole) {
    const result = read(whole);
    if (result !== null) return result;
  }
  for (let count = 0, start = text.indexOf('{'); start !== -1 && count < MAX_CANDIDATES; start = text.indexOf('{', start + 1)) {
    const end = closingBrace(text, start);
    if (end === -1) continue;
    count += 1;
    const fields = unwrap(parseJson(text.slice(start, end + 1)));
    if (!fields) continue;
    const result = read(fields);
    if (result !== null) return result;
  }
  return null;
}

function readVote(value: unknown): Exclude<Vote, 'pending'> | undefined {
  return typeof value === 'string' ? VOTES.get(value.trim().toLowerCase()) : undefined;
}

function readReason(value: unknown): string | null {
  const reason = typeof value === 'string' ? value : value === undefined || value === null ? '' : JSON.stringify(value);
  const trimmed = reason.trim();
  return trimmed && trimmed.length <= MAX_REASON_LENGTH ? trimmed : null;
}

/**
 * The vote a model cast, or null when it cast none that can be read with
 * certainty. A vote is never taken from prose, and never without a reason.
 */
export function readAgentVote(content: string): ProviderResult | null {
  return readAnswer(content, (fields) => {
    // A vote that was cast but unreadable is not rescued from another field.
    const vote = readVote(field(fields, VOTE_KEYS));
    const reason = vote ? readReason(field(fields, REASON_KEYS)) : null;
    return vote && reason !== null ? { vote, response: reason } : null;
  });
}

export function parseAgentVote(content: string): ProviderResult {
  const vote = readAgentVote(content);
  if (!vote) throw new DecisionServiceError('模型未返回有效的 JSON 投票和答复，请检查模型及角色 Prompt。', 'INVALID_AGENT_RESULT');
  return vote;
}

/** Whether a model judged a motion special, meaning that every node has to approve it. */
export function readMotionJudgement(content: string): MotionJudgement | null {
  return readAnswer(content, (fields) => {
    const value = field(fields, SPECIAL_KEYS);
    const specialMotion = typeof value === 'boolean' ? value : typeof value === 'string' ? FLAGS.get(value.trim().toLowerCase()) : undefined;
    return specialMotion === undefined ? null : { specialMotion, reason: readReason(field(fields, REASON_KEYS)) ?? '' };
  });
}
