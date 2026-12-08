/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: the hints of the selector say that a click enters.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { BOOT_STAGE_PRESETS, BootScene, getBootStageLayout } from './BootIntro';

describe('BootScene', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN');
  });

  it('renders the POST transcript and sizes the embedded MAGI in the IPL phase', () => {
    const markup = renderToStaticMarkup(<BootScene phase="magi" />);

    expect(markup).toContain('class="boot-intro boot-post"');
    expect(markup).toContain('data-boot-layout="landscape"');
    expect(markup).toContain('data-boot-phase="magi"');
    expect(markup).toContain('--boot-stage-width:1309.4737px');
    expect(markup).toContain('--boot-stage-height:720px');
    expect(markup).toContain('MAGI BASIC Decision-making SYSTEM');
    expect(markup).toContain('COPYRIGHT (C) NERV');
    expect(markup).toContain('SYSTEM MEMORY');
    expect(markup).toContain('SCIENTIST / LOGIC');
    expect(markup).not.toContain('系统内存');
    expect(markup).toContain('&gt; IPL 00C0,MAGI_EXEC');
    expect(markup).toContain('--magi-boot-size:min(100%, 430px)');
    expect(markup).toContain('--magi-boot-background:transparent');
    expect(markup).toContain('--magi-ring-duration:878ms');
    expect(markup.match(/boot-node-row is-waiting/g)).toHaveLength(3);
    expect(markup.match(/aria-label="WAITING"/g)).toHaveLength(3);
    expect(markup.match(/boot-wait-dots/g)).toHaveLength(3);
    expect(markup).not.toContain('>PASS</b>');
    expect(markup).not.toContain('THREE INDEPENDENT SYSTEMS ONLINE');
    expect(markup).not.toContain('START DECISION_CONSOLE');
  });

  it('renders a terminal ready prompt only after the MAGI sequence completes', () => {
    const markup = renderToStaticMarkup(<BootScene phase="post-stream" />);

    expect(markup).toContain('data-boot-phase="post-stream"');
    expect(markup).toContain('MELCHIOR-1');
    expect(markup).toContain('boot-node-row is-online');
    expect(markup).not.toContain('boot-node-row is-waiting');
    expect(markup).not.toContain('boot-wait-dots');
    expect(markup).toContain('boot-coprocessor-state is-online');
    expect(markup).toContain('ONLINE');
    expect(markup).toContain('THREE INDEPENDENT SYSTEMS ONLINE');
    expect(markup).toContain('MAGI SYSTEM READY');
    expect(markup).toContain('START DECISION_CONSOLE');
    expect(markup).toContain('boot-block-cursor');
    expect(markup).not.toContain('LOADING DISPLAY DRIVER');
    expect(markup).not.toContain('SELECT DISPLAY MODE');
  });

  it('renders a terminal-native mode selector with the chosen row highlighted', () => {
    const markup = renderToStaticMarkup(
      <BootScene phase="mode-select" selectedMode="original" />
    );

    expect(markup).toContain('data-boot-phase="mode-select"');
    expect(markup).toContain('SELECT DISPLAY MODE');
    expect(markup).toContain('ORIGINAL / ANIME STYLE');
    expect(markup).toContain('MODERN / DECISION HOME');
    expect(markup.match(/role="radio"/g)).toHaveLength(2);
    expect(markup).toContain('aria-checked="true" class="boot-mode-option is-selected"');
    expect(markup).toMatch(/boot-mode-options[\s\S]*boot-mode-help/);
    expect(markup).toContain('MAGI DIRECT-LINK INTERFACE');
    expect(markup).toContain('<kbd>↑</kbd> / <kbd>↓</kbd> 选择');
    expect(markup).toContain('点击直接进入');
    expect(markup).toContain('按回车键确认模式');
    expect(markup).toContain('点击选项，再点「进入」');
    expect(markup).toContain('aria-label="使用上下方向键选择，按回车键确认，或点击一项直接进入"');
    expect(markup).toContain('进入 MAGI DIRECT-LINK INTERFACE');
    expect(markup).toContain('aria-label="DISPLAY MODE SELECTION"');
    expect(markup).not.toContain('LOADING DIRECT LINK DISPLAY DRIVER');
  });

  it.each([
    ['zh-CN', '选择', '点击直接进入', '按回车键确认模式', '进入 MAGI DIRECT-LINK INTERFACE'],
    ['zh-TW', '選擇', '點擊直接進入', '按 Enter 確認模式', '進入 MAGI DIRECT-LINK INTERFACE'],
    ['en-US', 'SELECT', 'CLICK A ROW TO ENTER', 'PRESS ENTER TO CHOOSE MODE', 'ENTER MAGI DIRECT-LINK INTERFACE'],
    ['ja-JP', '選択', 'クリックで入る', 'Enter キーでモードを確定', 'MAGI DIRECT-LINK INTERFACE に入る']
  ])('keeps the terminal English and localizes only controls for %s', async (locale, select, click, enter, confirm) => {
    await i18n.changeLanguage(locale);
    const markup = renderToStaticMarkup(<BootScene phase="mode-select" selectedMode="original" />);

    expect(markup).toContain('SYSTEM MEMORY');
    expect(markup).toContain('CHANNEL 1');
    expect(markup).toContain('ONLINE');
    expect(markup).toContain('MAGI SYSTEM READY');
    expect(markup).toContain('SELECT DISPLAY MODE');
    expect(markup).toContain('MAGI DIRECT-LINK INTERFACE');
    expect(markup).toContain(`<kbd>↓</kbd> ${select}`);
    expect(markup).toContain(click);
    expect(markup).toContain(enter);
    expect(markup).toContain(confirm);
  });

  it('renders the MAGI graphic at its completed frame after animation fast-forward', () => {
    const markup = renderToStaticMarkup(
      <BootScene animationSkipped phase="mode-select" selectedMode="modern" />
    );

    expect(markup).toContain('magi-boot--complete');
  });

  it('prints a display-driver handoff after the command is entered', () => {
    const markup = renderToStaticMarkup(<BootScene phase="exit" selectedMode="original" />);

    expect(markup).toContain('data-boot-phase="exit"');
    expect(markup).toContain('[ENTER]');
    expect(markup).toContain('LOADING DIRECT-LINK DISPLAY DRIVER');
    expect(markup).toContain('MOUNTING SELECTED INTERFACE');
    expect(markup).not.toContain('boot-block-cursor');
  });

  it('drives the signal-loss phase through data-boot-phase and the shared blank duration', () => {
    const markup = renderToStaticMarkup(<BootScene phase="resync" />);

    expect(markup).toContain('data-boot-phase="resync"');
    expect(markup).toContain('--boot-resync-blank-ms:240ms');
    expect(markup).toContain('boot-exit-curtain');
  });

  it('expands the spare canvas axis while filling landscape and portrait viewports', () => {
    const landscape = getBootStageLayout(1280, 720);
    const portrait = getBootStageLayout(390, 844);
    const reportedPhone = getBootStageLayout(440, 956);
    const enlarged = getBootStageLayout(1920, 1080);

    expect(landscape.mode).toBe('landscape');
    expect(landscape.width).toBeGreaterThan(BOOT_STAGE_PRESETS.landscape.width);
    expect(landscape.height).toBe(BOOT_STAGE_PRESETS.landscape.height);
    expect(landscape.scale).toBe(0.95);

    expect(portrait.mode).toBe('portrait');
    expect(portrait.width).toBeCloseTo(BOOT_STAGE_PRESETS.portrait.width, 0);
    expect(portrait.height).toBeGreaterThan(BOOT_STAGE_PRESETS.portrait.height);
    expect(portrait.scale).toBe(0.5789);

    expect(reportedPhone.width * reportedPhone.scale).toBeCloseTo(418, 1);
    expect(reportedPhone.height * reportedPhone.scale).toBeCloseTo(934, 1);
    expect(enlarged.scale).toBe(1.25);
    expect(enlarged.width * enlarged.scale).toBeCloseTo(1872, 1);
    expect(enlarged.height * enlarged.scale).toBeCloseTo(1032, 1);
  });
});
