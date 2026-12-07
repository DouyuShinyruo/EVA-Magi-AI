/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 */
// Vitest runs in Node, while the production tsconfig intentionally omits Node globals.
// @ts-expect-error Node's built-in module is available to the test runtime.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./decision-home.css', import.meta.url), 'utf8');

describe('DecisionHome narrow viewport CSS', () => {
  it('keeps the shared screen noise layer inside the MAGI home border', () => {
    expect(css).toMatch(/\.magi-home > \.screen-noise\s*\{[^}]*inset:\s*0 1px 0 0;/);
  });

  it('constrains the reused MAGI network to the decision stage width', () => {
    expect(css).toMatch(/\.magi-home__decision-stage > \.magi-network\s*\{[^}]*width:\s*100%;[^}]*max-width:\s*600px;[^}]*min-width:\s*0;/);
  });

  it('defines the standby-to-deliberation layout and subject transform', () => {
    expect(css).toMatch(/\.magi-home__simulator\[data-phase="deliberation"\][\s\S]*?\.magi-home__deliberation-grid\s*\{[^}]*grid-template-columns:\s*minmax\(150px,\s*0\.22fr\)/);
    expect(css).toMatch(/\.magi-home__simulator\[data-phase="standby"\][\s\S]*?\.magi-network\s*\{[^}]*translate:\s*none;[^}]*transform:\s*none;/);
    expect(css).toMatch(/\.magi-home__simulator\[data-phase="final"\][\s\S]*?\.magi-network\s*\{[^}]*translate:\s*none;[^}]*transform:\s*scale\(1\)/);
  });

  it('defines the screenshot-inspired terminal information layers', () => {
    expect(css).toMatch(/\.magi-home__motion-banner\s*\{/);
    expect(css).toMatch(/\.magi-home__system-stack\s*,\s*\.magi-home__layer-stack\s*\{/);
    expect(css).toMatch(/\.magi-home__motion-banner\.verdict-rejected[\s\S]*?--home-alert/);
    expect(css).toContain('--home-review: #f1d35c;');
  });

  it('exposes failure, calibration, and live telemetry as instrument states', () => {
    expect(css).toMatch(/\.magi-home__failure-banner\s*\{[^}]*border:\s*1px solid rgba\(255, 88, 77, 0\.82\)/);
    expect(css).toMatch(/\.magi-home__instrument-overlay\s*\{[^}]*pointer-events:\s*none;/);
    expect(css).toMatch(/\.magi-home__threshold-bar::after\s*\{[^}]*width:\s*var\(--magi-level\)/);
    expect(css).toMatch(/\.magi-home__simulator\.phase-final \.magi-home__motion-result\s*\{/);
  });

  it('provides a reduced-motion fallback for the terminal transition', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.magi-home__motion-banner[\s\S]*?animation:\s*none;[\s\S]*?transition:\s*none;/);
  });

  it('adds subtle scanlines and renders the reused nodes as transparent outlines', () => {
    expect(css).toMatch(/\.magi-home__scanlines\s*\{[^}]*opacity:\s*1;[^}]*repeating-linear-gradient[\s\S]*?rgba\(0, 0, 0, 0\.12\)/);
    expect(css).toMatch(/\.magi-home__decision-stage \.agent-node\s*\{[^}]*background:\s*transparent;/);
    expect(css).toMatch(/\.magi-home__decision-stage \.vote-state\s*\{[^}]*min-height:\s*34px;[^}]*font-size:\s*clamp\(16px,/);
    expect(css).toMatch(/\.magi-home__decision-stage \.network-topology,[\s\S]*?stroke:\s*#69dca0;/);
    expect(css).toMatch(/\.agent-node\.vote-reject\s*\{\s*--node-outline:\s*#ff6258;/);
  });

  it('renders standby pending votes as inactive neutral states', () => {
    expect(css).toMatch(
      /\.magi-home__simulator\[data-phase="standby"\][^{]*\.agent-node\.vote-pending \.vote-state\s*\{[^}]*border-color:\s*#69716d;[^}]*color:\s*#8a918d;[^}]*text-shadow:\s*none;[^}]*box-shadow:\s*none;/
    );
  });

  it('positions node content and hotspots from the shared geometry variables', () => {
    for (const position of ['top', 'left', 'right']) {
      expect(css).toContain(`top: var(--decision-node-${position}-y);`);
      expect(css).toContain(`left: var(--decision-node-${position}-x);`);
      expect(css).toContain(`width: var(--decision-node-${position}-width);`);
      expect(css).toContain(`height: var(--decision-node-${position}-height);`);
      expect(css).toContain(`clip-path: var(--decision-node-${position}-clip);`);
    }
  });

  it('centers every content row in every node, so that no side outweighs the other', () => {
    expect(css).toMatch(
      /\.magi-home__decision-stage \.agent-node\s*\{[^}]*justify-items:\s*center;[^}]*text-align:\s*center;/
    );
    expect(css).not.toMatch(/\.magi-home__decision-stage \.agent-node\.right\s*\{[^}]*text-align:\s*right;/);
  });

  it('draws one exact topology with a uniform non-overdrawn stroke', () => {
    expect(css).toMatch(
      /\.magi-home__decision-stage \.network-links\s*\{[^}]*z-index:\s*1;/
    );
    expect(css).toMatch(
      /\.magi-home__decision-stage \.network-topology,[\s\S]*?stroke-width:\s*2;[^}]*stroke-linecap:\s*butt;[^}]*stroke-linejoin:\s*miter;/
    );
    // The outline of the core is drawn with the same stroke as the frames and the links.
    expect(css).toMatch(/\.magi-home__decision-stage \.network-topology,\s*\.magi-home__decision-stage \.network-core,/);
    expect(css).not.toContain('mask-image: url("data:image/svg+xml');
  });

  it('maps each invisible config hotspot hover and keyboard focus to its visible node', () => {
    for (const position of ['top', 'left', 'right']) {
      expect(css).toContain(
        `.magi-home__node-hotspot.is-${position} button:not(:disabled):is(:hover, :focus-visible, :active)) .agent-node.${position}`
      );
    }
    expect(css).toMatch(/\.agent-node\.right\s*\{[\s\S]*?drop-shadow\(0 0 14px/);
    expect(css).toMatch(/\.network-node-frame\.is-right\s*\{[^}]*opacity:\s*1;[^}]*stroke-width:\s*4;/);
  });

  it('allows mobile content to expose layout errors instead of clipping them', () => {
    expect(css).toMatch(/@media \(max-width: 760px\)[\s\S]*?\.magi-home\s*\{[^}]*overflow:\s*visible;/);
    expect(css).toMatch(/@media \(max-width: 480px\)[\s\S]*?grid-template-areas:[\s\S]*?"subject"[\s\S]*?"execute"[\s\S]*?"error"/);
  });

  it('hides both calibration rails on narrow viewports despite the flex rule specificity', () => {
    expect(css).toMatch(
      /@media \(max-width: 760px\)[\s\S]*?\.magi-home__calibration-rail,\s*\.magi-home__calibration-rail\.is-left\s*\{[^}]*display:\s*none;/
    );
  });

  it('lets a phone on its side scroll, and keeps the figure readable there in every phase', () => {
    const query = '@media (min-width: 761px) and (max-height: 560px)';
    const start = css.indexOf(query);
    const block = css.slice(start, css.indexOf('\n}', start));
    expect(block).toMatch(
      /\.magi-home:has\(\.magi-home__simulator\)\s*\{[^}]*height:\s*auto;[^}]*min-height:\s*calc\(100svh - 32px\);/
    );
    expect(block).toMatch(
      /\.magi-home \.magi-home__simulator:is\(\[data-phase="standby"\], \[data-phase="deliberation"\], \[data-phase="final"\], \[data-phase="error"\]\) \.magi-home__decision-stage\s*\{[^}]*min-height:\s*320px;/
    );
    // Both rules only win because they come after the desktop ones that lock the page and let the stage shrink.
    expect(start).toBeGreaterThan(css.indexOf('height: calc(100dvh - 32px);'));
    const shrinking = [...css.matchAll(/\.magi-home__decision-stage\s*\{[^}]*container-type:\s*size;\s*min-height:\s*0;/g)];
    expect(shrinking.length).toBeGreaterThan(0);
    expect(start).toBeGreaterThan(shrinking.at(-1)!.index!);
  });

  it('allows history titles, metadata and response paragraphs to wrap', () => {
    expect(css).toMatch(/\.magi-home__detail-heading h2\s*\{[^}]*overflow-wrap:\s*anywhere;/);
    expect(css).toMatch(/\.magi-home__agent-output dd\s*\{[^}]*overflow-wrap:\s*anywhere;/);
    expect(css).toMatch(/\.magi-home__response-copy p\s*\{[^}]*overflow-wrap:\s*anywhere;/);
  });
});
