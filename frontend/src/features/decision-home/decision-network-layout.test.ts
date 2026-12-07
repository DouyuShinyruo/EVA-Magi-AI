/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: the figure is three frames of one shape packed around the core, even on both sides.
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DECISION_NETWORK_METRICS,
  createDecisionNetworkLayout,
  toDecisionNetworkCorePath,
  toDecisionNetworkCssVariables,
  toDecisionNetworkTopologyPath,
  toDecisionNetworkFramePath,
  toDecisionNetworkConnectorPath,
  type DecisionNetworkLayout,
  type SvgPoint,
} from './decision-network-layout';

type Point = readonly [number, number];

/** The lengths of the sides of a closed outline, in order. */
function sides(points: readonly Point[]): number[] {
  return points.map(([x, y], index) => {
    const [nextX, nextY] = points[(index + 1) % points.length];
    return Math.hypot(nextX - x, nextY - y);
  });
}

/** Whether a point lies on one of the sides of a closed outline. */
function onOutline(points: readonly Point[], [x, y]: Point): boolean {
  return points.some(([ax, ay], index) => {
    const [bx, by] = points[(index + 1) % points.length];
    const along = Math.hypot(bx - ax, by - ay);
    const turn = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / along;
    const within = x >= Math.min(ax, bx) - 0.01 && x <= Math.max(ax, bx) + 0.01 && y >= Math.min(ay, by) - 0.01 && y <= Math.max(ay, by) + 0.01;
    return Math.abs(turn) < 0.01 && within;
  });
}

const mirrored = (layout: DecisionNetworkLayout, [x, y]: SvgPoint): SvgPoint => [layout.viewBox.width - x, y];

describe('decision network geometry', () => {
  it('draws three frames of one shape', () => {
    const { frames } = createDecisionNetworkLayout();
    const shape = sides(frames.top.points).map((side) => side.toFixed(4));
    expect(sides(frames.left.points).map((side) => side.toFixed(4))).toEqual(shape);
    expect(sides(frames.right.points).map((side) => side.toFixed(4))).toEqual(shape);
    // Each frame is an octagon: eight sides, of which four are cuts and four are edges.
    expect(shape).toHaveLength(8);
  });

  it('is even on both sides of the middle, frame by frame and as a whole', () => {
    const layout = createDecisionNetworkLayout();
    for (const [x, y] of layout.frames.top.points) {
      expect(layout.frames.top.points).toContainEqual(mirrored(layout, [x, y]));
    }
    for (const [x, y] of layout.frames.left.points) {
      expect(layout.frames.right.points).toContainEqual(mirrored(layout, [x, y]));
    }
    for (const [x, y] of layout.core.points) {
      expect(layout.core.points).toContainEqual(mirrored(layout, [x, y]));
    }
    const [, left, right] = layout.connectors;
    expect(right.start[0]).toBeCloseTo(mirrored(layout, left.start)[0], 2);
    expect(right.start[1]).toBeCloseTo(left.start[1], 2);
    expect(right.end[0]).toBeCloseTo(mirrored(layout, left.end)[0], 2);
    expect(right.end[1]).toBeCloseTo(left.end[1], 2);
  });

  it('packs the frames around the core the way the series draws the Tokyo-3 unit', () => {
    const layout = createDecisionNetworkLayout();
    const { top, left, right } = layout.frames;
    // One frame straight above the core, two beside it, level with it.
    expect(top.box.x + top.box.width / 2).toBe(300);
    expect(layout.core.centre).toEqual([300, 284]);
    expect(left.box.y + left.box.height / 2).toBe(layout.core.centre[1]);
    expect(right.box.y).toBe(left.box.y);
    // BALTHASAR above, CASPER at the lower left, MELCHIOR at the lower right.
    expect(left.box.x + left.box.width).toBeLessThan(top.box.x + top.box.width);
    expect(left.box.x + left.box.width).toBeGreaterThan(top.box.x);
    // Packed: the links are short, and the cut corners of the frames keep a visible lane between them.
    expect(top.box.y + top.box.height).toBe(222);
    expect(left.box.y).toBe(199);
  });

  it('links every frame straight to the core from edge to edge, and nothing else', () => {
    const layout = createDecisionNetworkLayout();
    expect(layout.connectors.map(({ id }) => id)).toEqual(['top', 'left', 'right']);
    for (const connector of layout.connectors) {
      expect(onOutline(layout.core.points, connector.start), `${connector.id} starts on the core`).toBe(true);
      expect(onOutline(layout.frames[connector.id].points, connector.end), `${connector.id} ends on its frame`).toBe(true);
      expect(Math.hypot(connector.end[0] - connector.start[0], connector.end[1] - connector.start[1])).toBeGreaterThan(20);
    }
    const [top, left, right] = layout.connectors;
    expect(top.start[0]).toBe(top.end[0]);
    expect(top.end[1]).toBeLessThan(top.start[1]);
    expect(left.end[0]).toBeLessThan(left.start[0]);
    expect(left.end[1]).toBe(left.start[1]);
    expect(right.end[0]).toBeGreaterThan(right.start[0]);
    expect(right.end[1]).toBe(right.start[1]);
  });

  it('keeps the whole figure inside the viewBox, with the frames clear of the core', () => {
    const layout = createDecisionNetworkLayout();
    const { width, height } = layout.viewBox;
    const points = [...layout.core.points, ...layout.connectors.flatMap(({ start, end }) => [start, end]),
      ...Object.values(layout.frames).flatMap((frame) => frame.points)];
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(height);
    }
    const [coreLeft, coreTop] = layout.core.points[0];
    const [coreRight, coreBottom] = layout.core.points[4];
    for (const frame of Object.values(layout.frames)) {
      const apart = frame.box.x >= coreRight || frame.box.x + frame.box.width <= coreLeft
        || frame.box.y >= coreBottom || frame.box.y + frame.box.height <= coreTop;
      expect(apart, frame.position).toBe(true);
    }
  });

  it('moves a frame and the end of its link together when the metrics change', () => {
    const layout = createDecisionNetworkLayout({
      ...DEFAULT_DECISION_NETWORK_METRICS,
      centres: { ...DEFAULT_DECISION_NETWORK_METRICS.centres, left: [100, 340] }
    });
    const left = layout.connectors.find(({ id }) => id === 'left');
    expect(layout.frames.left.box).toEqual({ x: 2, y: 255, width: 196, height: 170 });
    expect(left?.end).toEqual([198, 340]);
    expect(onOutline(layout.frames.left.points, left!.end)).toBe(true);
  });

  it('scales every frame, the core and every connector with the viewBox', () => {
    const base = createDecisionNetworkLayout();
    const scaled = createDecisionNetworkLayout({
      ...DEFAULT_DECISION_NETWORK_METRICS,
      viewBox: { width: 1200, height: 840 }
    });
    const doubled = ([x, y]: SvgPoint): SvgPoint => [x * 2, y * 2];
    for (const position of ['top', 'left', 'right'] as const) {
      scaled.frames[position].points.forEach(([x, y], index) => {
        const [baseX, baseY] = doubled(base.frames[position].points[index]);
        expect(x).toBeCloseTo(baseX, 1);
        expect(y).toBeCloseTo(baseY, 1);
      });
      expect(scaled.frames[position].clipPath).toBe(base.frames[position].clipPath);
    }
    scaled.core.points.forEach(([x, y], index) => {
      const [baseX, baseY] = doubled(base.core.points[index]);
      expect(x).toBeCloseTo(baseX, 1);
      expect(y).toBeCloseTo(baseY, 1);
    });
    scaled.connectors.forEach((connector, index) => {
      const baseConnector = base.connectors[index];
      expect(connector.id).toBe(baseConnector.id);
      expect(connector.start[0]).toBeCloseTo(baseConnector.start[0] * 2, 1);
      expect(connector.start[1]).toBeCloseTo(baseConnector.start[1] * 2, 1);
      expect(connector.end[0]).toBeCloseTo(baseConnector.end[0] * 2, 1);
      expect(connector.end[1]).toBeCloseTo(baseConnector.end[1] * 2, 1);
    });
  });

  it('exposes the frames and the core as CSS percentages for HTML content and hit targets', () => {
    const variables = toDecisionNetworkCssVariables(createDecisionNetworkLayout());

    expect(variables).toMatchObject({
      '--decision-node-top-x': '33.67%',
      '--decision-node-top-y': '12.38%',
      '--decision-node-top-width': '32.67%',
      '--decision-node-top-height': '40.48%',
      '--decision-node-left-x': '1.5%',
      '--decision-node-left-y': '47.38%',
      '--decision-node-right-x': '65.83%',
      '--decision-core-x': '50%',
      '--decision-core-y': '67.62%'
    });
    // The cut corners of the clip-path are the same share of every frame, and stay inside it.
    for (const position of ['top', 'left', 'right'] as const) {
      const clip = variables[`--decision-node-${position}-clip`];
      expect(clip).toMatch(/^polygon\(/);
      expect(clip).toBe(variables['--decision-node-top-clip']);
      const shares = [...clip.matchAll(/([\d.]+)%/g)].map((match) => Number(match[1]));
      expect(shares).toHaveLength(16);
      for (const share of shares) {
        expect(share).toBeGreaterThanOrEqual(0);
        expect(share).toBeLessThanOrEqual(100);
      }
    }
  });

  it('builds one topology path from the frames, the core and the links between them', () => {
    const layout = createDecisionNetworkLayout();
    const path = toDecisionNetworkTopologyPath(layout);

    expect(path.match(/Z/g)).toHaveLength(4);
    const framePath = toDecisionNetworkFramePath(layout);
    const corePath = toDecisionNetworkCorePath(layout);
    const connectorPath = toDecisionNetworkConnectorPath(layout);
    expect(framePath.match(/Z/g)).toHaveLength(3);
    expect(corePath.match(/Z/g)).toHaveLength(1);
    expect(connectorPath.match(/M/g)).toHaveLength(3);
    expect(connectorPath).not.toContain('Z');
    expect(path).toBe(framePath + corePath + connectorPath);
  });
});
