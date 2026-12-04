/* Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html */
import { describe, expect, it } from 'vitest';
import { parseAgentVote, readAgentVote, readMotionJudgement } from './model-answer';

describe('readAgentVote', () => {
  it('reads a plain answer', () => {
    expect(readAgentVote('{"vote":"approve","reason":"证据充分"}')).toEqual({ vote: 'approve', response: '证据充分' });
  });

  it.each([
    ['a fenced answer', '```json\n{"vote":"abstain","reason":"信息不足"}\n```', 'abstain', '信息不足'],
    ['a fence without a language', '```\n{"vote":"abstain","reason":"信息不足"}\n```', 'abstain', '信息不足'],
    ['an answer inside prose', '我的判断如下：{"vote":"abstain","reason":"信息不足"} 请复核。', 'abstain', '信息不足'],
    ['a wrapped answer', '{"result":{"vote":"reject","reason":"风险过高"},"model":"x"}', 'reject', '风险过高'],
    ['an answer in an array', '[{"vote":"reject","reason":"风险过高"}]', 'reject', '风险过高'],
    ['other field names', '{"decision":"reject","explanation":"风险过高"}', 'reject', '风险过高'],
    ['a Chinese reason key', '{"vote":"abstain","理由":"信息不足"}', 'abstain', '信息不足'],
    ['loose field names', '{" Vote ":" Approve ","Reason":"ok"}', 'approve', 'ok'],
    ['participles', '{"vote":"approved","reason":"ok"}', 'approve', 'ok'],
    ["bare keys and single quotes", "{vote: 'reject', reason: '风险过高'}", 'reject', '风险过高'],
    ['a trailing comma', '{"vote":"approve","reason":"ok",}', 'approve', 'ok'],
    ['Python literals', '{"vote":"approve","reason":"ok","checked":True,"notes":None}', 'approve', 'ok'],
    ['a quoted apostrophe', "{'vote': 'approve', 'reason': 'it\\'s fine'}", 'approve', "it's fine"],
    ['an apostrophe escaped inside double quotes', '{"vote":"approve","reason":"it\\\'s fine"}', 'approve', "it's fine"],
    ['a reason given as a list', '{"vote":"approve","reason":["风险可控","建议复核"]}', 'approve', '["风险可控","建议复核"]'],
  ])('reads %s', (_case, content, vote, response) => {
    expect(readAgentVote(content)).toEqual({ vote, response });
  });

  it('keeps the line breaks of a reason that was written over several lines', () => {
    expect(readAgentVote('{"vote":"approve","reason":"第一行\n第二行"}')).toEqual({ vote: 'approve', response: '第一行\n第二行' });
  });

  it('reads JSON that the model quoted as a string', () => {
    const vote = { vote: 'approve', reason: '转了两道' };
    expect(readAgentVote(JSON.stringify(JSON.stringify(vote)))).toEqual({ vote: 'approve', response: '转了两道' });
  });

  it('ignores what a reasoning model wrote before its answer', () => {
    const thinking = '<think>例如可以否决：{"vote":"reject","reason":"只是思考"}</think>\n';
    expect(readAgentVote(`${thinking}{"vote":"approve","reason":"风险可控"}`)).toEqual({ vote: 'approve', response: '风险可控' });
  });

  it.each([
    ['free words', 'I do not approve this'],
    ['a vote in another language', '否决'],
    ['a vote in another language inside JSON', '{"vote":"拒绝","reason":"no"}'],
    ['a vote without a reason', '{"vote":"approve"}'],
    ['an empty reason', '{"vote":"approve","reason":""}'],
    ['a blank reason', '{"vote":"approve","reason":"  "}'],
    ['a number as a vote', '{"vote":1,"reason":"ok"}'],
    // Names that every object inherits are not votes.
    ['an inherited object name as a vote', '{"vote":"constructor","reason":"ok"}'],
    ['another inherited object name as a vote', '{"vote":"toString","reason":"ok"}'],
    ['hidden thinking offered as the reason', '{"vote":"approve","thinking":"…","reasoning":"…"}'],
    ['two contradicting votes', '{"vote":"拒绝","decision":"approve","reason":"ok"}'],
    ['only an example inside the thinking', '<think>{"vote":"approve","reason":"只是思考"}</think>'],
    ['an answer cut off inside the vote', '{"vote":"app'],
    ['an answer cut off before the reason', '{"vote":"approve","rea'],
    ['an answer cut off inside the reason key', '{"vote":"approve","reason'],
    ['an answer cut off at the opening quote of the reason', '{"vote":"approve","reason":"'],
    // A vote that was not delivered in full is not a vote, even when the vote itself looks complete.
    ['an answer cut off inside the reason', '{"vote":"approve","reason":"证据表明方案可行，但需要注意'],
    ['an answer cut off in a later field', '{"vote":"approve","reason":"证据充分","risks":"中等'],
    ['an answer cut off inside a nested object', '{"vote":"approve","reason":"证据充分","extra":{"a":1'],
    ['an answer missing its last brace', '{"vote":"approve","reason":"ok"'],
    ['an oversized reason', JSON.stringify({ vote: 'approve', reason: 'x'.repeat(32_001) })],
    ['an empty answer', ''],
  ])('refuses %s', (_case, content) => {
    expect(readAgentVote(content)).toBeNull();
    expect(() => parseAgentVote(content)).toThrow();
  });

  it('does not spend long on an answer made of braces', () => {
    const content = '{"vote":"approve","reason":"ok"}'.repeat(20_000);
    const started = Date.now();
    expect(readAgentVote(content)).toEqual({ vote: 'approve', response: 'ok' });
    expect(Date.now() - started).toBeLessThan(2_000);
  });
});

describe('readMotionJudgement', () => {
  it('reads whether the model judged a motion special, and why', () => {
    expect(readMotionJudgement('{"special":true,"reason":"涉及总部自爆"}')).toEqual({ specialMotion: true, reason: '涉及总部自爆' });
    expect(readMotionJudgement('判断：```json\n{"special": false, "reason": "日常事务"}\n```')).toEqual({ specialMotion: false, reason: '日常事务' });
  });

  it('does without a reason', () => {
    expect(readMotionJudgement('{"special":false}')).toEqual({ specialMotion: false, reason: '' });
  });

  it.each([
    ['a string flag', '{"special":"true"}', true],
    ['an underscored key', '{"is_special": true}', true],
    ['a negative in words', '{"special":"no"}', false],
    ['a numbered key', '{"isSpecial": "Yes"}', true],
  ])('reads %s', (_case, content, specialMotion) => {
    expect(readMotionJudgement(content)?.specialMotion).toBe(specialMotion);
  });

  it.each([
    '{"reason":"日常事务"}',
    '{"special":"maybe"}',
    '{"special":"constructor"}',
    '{"special":"toString"}',
    '特别议案',
    '{"vote":"approve","reason":"ok"}',
    '{"special":true,"reason":"涉及',
  ])('refuses %s', (content) => {
    expect(readMotionJudgement(content)).toBeNull();
  });
});
