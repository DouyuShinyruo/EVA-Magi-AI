/* Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html */
import { describe, expect, it } from 'vitest';
import { motionClassCopy, sentencesOnOneLine, settledLabel, verdictDetailKey, verdictTagged, voteTally } from './verdict-copy';

describe('verdict copy helpers', () => {
  it('explains ordinary verdicts by majority and special ones by unanimity', () => {
    expect(verdictDetailKey('approved')).toBe('verdict.approvedDetail');
    expect(verdictDetailKey('rejected', false)).toBe('verdict.rejectedDetail');
    expect(verdictDetailKey('review')).toBe('verdict.reviewDetail');
    expect(verdictDetailKey('approved', true)).toBe('verdict.specialApprovedDetail');
    expect(verdictDetailKey('rejected', true)).toBe('verdict.specialRejectedDetail');
    expect(verdictDetailKey('review', true)).toBe('verdict.specialReviewDetail');
    expect(verdictDetailKey('pending', true)).toBe('verdict.pendingDetail');
  });

  it('tags the verdict of a special motion only', () => {
    expect(verdictTagged('否决', true, '特别议案')).toBe('否决 · 特别议案');
    expect(verdictTagged('否决', false, '特别议案')).toBe('否决');
    expect(verdictTagged('否决', undefined, '特别议案')).toBe('否决');
    expect(verdictTagged('否决', true, '')).toBe('否决');
  });

  it('names a special motion as such instead of a priority that would contradict it', () => {
    expect(motionClassCopy('普通', true, '特别议案')).toBe('特别议案');
    expect(motionClassCopy('普通', false, '特别议案')).toBe('普通');
    expect(motionClassCopy('普通', undefined, '特别议案')).toBe('普通');
    expect(motionClassCopy('普通', true, '')).toBe('普通');
  });

  it('tags a verdict as a ruling only when one stands', () => {
    expect(settledLabel('通过', true, '人工裁决')).toBe('通过 · 人工裁决');
    expect(settledLabel('通过', false, '人工裁决')).toBe('通过');
    expect(settledLabel('通过', true, '')).toBe('通过');
  });

  it('sets two sentences on one line the way the script writes them', () => {
    expect(sentencesOnOneLine('zh-CN', 'MAGI 未下结论。', '由司令承担最终责任。')).toBe('MAGI 未下结论。由司令承担最终责任。');
    expect(sentencesOnOneLine('zh-TW', '一。', '二。')).toBe('一。二。');
    expect(sentencesOnOneLine('ja-JP', '一。', '二。')).toBe('一。二。');
    expect(sentencesOnOneLine('en-US', 'MAGI reached no verdict.', 'The commander makes the call.'))
      .toBe('MAGI reached no verdict. The commander makes the call.');
    expect(sentencesOnOneLine('en', 'One.', 'Two.')).toBe('One. Two.');
    // A script nobody named falls back on the space, which is wrong for fewer scripts than no space is.
    expect(sentencesOnOneLine('', 'One.', 'Two.')).toBe('One. Two.');
  });

  it('counts the votes of the three nodes for the line under a ruling', () => {
    const votes = { 'MELCHIOR-1': 'approve', 'BALTHASAR-2': 'abstain', 'CASPER-3': 'reject' } as const;
    expect(voteTally(votes, '通过', '否决', '弃权')).toBe('1 通过 / 1 否决 / 1 弃权');
    expect(voteTally({ ...votes, 'CASPER-3': 'approve' }, '通过', '否决', '弃权')).toBe('2 通过 / 0 否决 / 1 弃权');
    // A vote that never arrived is none of the three.
    expect(voteTally({ 'MELCHIOR-1': 'approve' }, '通过', '否决', '弃权')).toBe('1 通过 / 0 否决 / 0 弃权');
    expect(voteTally(undefined, '通过', '否决', '弃权')).toBe('0 通过 / 0 否决 / 0 弃权');
  });
});
