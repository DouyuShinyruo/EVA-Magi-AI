/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: the settled verdict takes the colour of its outcome.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error The test runs in Node; the app intentionally does not ship Node typings.
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('./decision-home-anime-original.css', import.meta.url), 'utf8');

describe('direct-link stylesheet isolation', () => {
  it('does not leak shared MAGI or terminal class names into the boot screen', () => {
    const sharedSelectors = [
      'terminal-orange',
      'magi-network',
      'magi-outline',
      'magi-label',
      'agent-name'
    ];

    sharedSelectors.forEach((selector) => {
      expect(css).not.toMatch(new RegExp(`^\\.${selector}\\b`, 'm'));
      expect(css).toContain(`.direct-link-page .${selector}`);
    });
  });

  it('keeps the reduced-motion reset inside the direct-link page', () => {
    expect(css).not.toMatch(/^\s*\*\s*,/m);
    expect(css).toContain('.direct-link-page *::before');
  });

  it('defines landscape reflow, keeps the toolbar visible while collapsing input, and animates only network motion', () => {
    expect(css).toContain('@media (orientation: landscape)');
    expect(css).toMatch(/\.motion-composer\.is-collapsed\s*\{[^}]*max-height:\s*100px;[^}]*pointer-events:\s*auto/);
    expect(css).toMatch(/\.direct-link-page \.magi-network\s*\{[^}]*transition:\s*transform 520ms/);
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toMatch(/\.motion-composer\s*\{[^}]*width:\s*100%/);
    expect(css).toMatch(/@media \(orientation: landscape\)[\s\S]*?\.motion-composer\s*\{[^}]*max-height:\s*104px/);
    expect(css).toMatch(/@media \(min-width: 720px\) and \(orientation: portrait\)[\s\S]*?\.motion-composer__controls\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) minmax\(190px, 220px\)/);
  });

  it('scopes input-only styles to the composer form so nested settings remain visible', () => {
    expect(css).toContain('.motion-composer__form label');
    expect(css).not.toMatch(/\.motion-composer label\s*\{/);
    expect(css).toContain('.motion-composer__form legend');
    expect(css).not.toMatch(/\.motion-composer legend\s*\{/);
    expect(css).toContain('.motion-composer__form fieldset');
    expect(css).not.toMatch(/\.motion-composer fieldset\s*\{/);
  });

  it('layers terminal information independently from centered MAGI geometry', () => {
    expect(css).toContain('.direct-link-page .terminal-calibration-layer');
    expect(css).toContain('.direct-link-page .terminal-information-layer');
    expect(css).toContain('.direct-link-page .terminal-connection-layer');
    expect(css).toContain('.direct-link-page .terminal-network-layer');
    expect(css).toMatch(/\.terminal-connection-layer \.terminal-orange\s*\{[^}]*filter:\s*url\(#orange-glow-connection\)/);
    expect(css).toMatch(/\.direct-link-workspace\s*\{[^}]*width:\s*100vw/);
  });

  it('thickens every agent outline segment, including its shared core boundary', () => {
    expect(css).toMatch(/\.agent-module:hover \.magi-outline,[\s\S]*?\.agent-module:focus-visible \.magi-outline\s*\{[^}]*stroke-width:\s*5px/);
    expect(css).toMatch(/\.agent-module:hover \.magi-outline--shared,[\s\S]*?\.agent-module:focus-visible \.magi-outline--shared\s*\{[^}]*stroke-width:\s*7px/);
    expect(css).toMatch(/\.agent-module:focus-visible \.magi-outline\s*\{[^}]*stroke-dasharray:\s*16 7/);
  });

  it('keeps rejection red inside the vote badge', () => {
    expect(css).not.toMatch(/\.agent-module\.vote-reject\s*\{[^}]*color:\s*var\(--direct-red\)/);
    expect(css).toMatch(/\.vote-box--reject\s*\{[^}]*stroke:\s*var\(--direct-red\)/);
    expect(css).toMatch(/\.vote-text--reject\s*\{[^}]*fill:\s*var\(--direct-red\)/);
  });

  it('restores terminal information brightness in the final phase', () => {
    expect(css).not.toMatch(/\.phase-final \.terminal-chrome\s*\{[^}]*opacity:\s*0\.18/);
    expect(css).toMatch(/\.phase-deliberation \.terminal-chrome\s*\{[^}]*opacity:\s*0\.18/);
  });

  it('tints the settled verdict with the colour of its outcome and lets it wait for the modules', () => {
    expect(css).toMatch(/\.verdict-line--approved \.verdict-line__label\s*\{[^}]*filter:\s*url\(#green-glow\)/);
    expect(css).toMatch(/\.verdict-line--rejected \.verdict-line__label\s*\{[^}]*filter:\s*url\(#red-glow\)/);
    expect(css).toMatch(/\.verdict-line--review \.verdict-line__label\s*\{[^}]*filter:\s*url\(#amber-glow\)/);
    expect(css).toMatch(/\.direct-link-page \.verdict-line\s*\{[^}]*animation:\s*direct-link-verdict-in[^;]*520ms/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.verdict-line\s*\{\s*animation-delay:\s*0ms !important/);
  });

  it('renders command buttons as animated EVA stripe controls with inverted hover colors', () => {
    expect(css).toMatch(/\.motion-composer__form button\[type="submit"\],\s*\.direct-link-new-motion\s*\{[^}]*color:\s*#050504;[^}]*background:\s*var\(--direct-orange\)/);
    expect(css).toMatch(/\.motion-composer__form button\[type="submit"\]::before,[\s\S]*?background-image:[\s\S]*?repeating-linear-gradient\(\s*135deg,\s*var\(--direct-button-stripe\) 0 7px,\s*transparent 7px 15px[\s\S]*?background-size:\s*100% 5px, 100% 5px/);
    expect(css).not.toContain('.motion-composer__form button[type="submit"]::after');
    expect(css).toMatch(/\.motion-composer__form button\[type="submit"\]:not\(:disabled\):hover,[\s\S]*?--direct-button-stripe:\s*var\(--direct-orange\);[^}]*color:\s*var\(--direct-orange\);[^}]*background:\s*#050504/);
    expect(css).toMatch(/animation:\s*direct-link-command-stripes 850ms linear infinite/);
    expect(css).toMatch(/@keyframes direct-link-command-stripes\s*\{[\s\S]*?translate3d\(-21\.213px, 0, 0\)[\s\S]*?translate3d\(0, 0, 0\)/);
    expect(css).not.toMatch(/direct-link-command-stripes (?:420|600)ms/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?animation-duration:\s*0\.01ms !important/);
  });
});
