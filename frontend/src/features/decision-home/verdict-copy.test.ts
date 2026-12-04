/* Copyright (C) 2026 DouyuShinyruo
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html */
import { describe, expect, it } from 'vitest';
import { motionClassCopy, verdictDetailKey, verdictTagged } from './verdict-copy';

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
});
