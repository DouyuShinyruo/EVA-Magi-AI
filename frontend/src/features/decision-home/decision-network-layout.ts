/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: three frames of one shape packed around the core, as the Tokyo-3 unit is drawn in the series.
 */

export type DecisionNodePosition = 'top' | 'left' | 'right';
export type SvgPoint = readonly [x: number, y: number];

export interface DecisionNodeBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface DecisionNodeFrame {
  readonly position: DecisionNodePosition;
  readonly box: DecisionNodeBox;
  readonly points: readonly SvgPoint[];
  readonly clipPath: string;
}

export interface DecisionNetworkConnector {
  readonly id: DecisionNodePosition;
  /** On the outline of the core. */
  readonly start: SvgPoint;
  /** On the frame of the node. */
  readonly end: SvgPoint;
}

/** An octagon: a rectangle with its four corners cut by the same amount, so it is even on both axes. */
export interface Outline {
  readonly centre: SvgPoint;
  readonly width: number;
  readonly height: number;
  readonly chamfer: number;
}

export interface DecisionNetworkMetrics {
  /** Keeps the proportions of the grid below, so that the figure only scales. */
  readonly viewBox: {
    readonly width: number;
    readonly height: number;
  };
  /** The three frames share one shape, so that no personality outweighs another. */
  readonly frame: Pick<Outline, 'width' | 'height' | 'chamfer'>;
  /**
   * Frame centres. The lower two mirror each other about the middle and sit
   * level with the core, so that the links to them run straight across.
   */
  readonly centres: Readonly<Record<DecisionNodePosition, SvgPoint>>;
  /** The outline drawn around the MAGI label. */
  readonly core: Outline;
}

export interface DecisionNetworkLayout {
  readonly viewBox: DecisionNetworkMetrics['viewBox'];
  readonly frames: Readonly<Record<DecisionNodePosition, DecisionNodeFrame>>;
  readonly core: { readonly centre: SvgPoint; readonly points: readonly SvgPoint[] };
  readonly connectors: readonly DecisionNetworkConnector[];
}

/** The grid every number of the default metrics is written on. */
const GRID = { width: 600, height: 420 };

/**
 * One frame above and two beside the core, the way the Tokyo-3 unit is drawn
 * in the series: BALTHASAR above, CASPER at the lower left, MELCHIOR at the
 * lower right. The frames are packed as closely as their cut corners allow.
 */
export const DEFAULT_DECISION_NETWORK_METRICS: DecisionNetworkMetrics = {
  viewBox: GRID,
  frame: { width: 196, height: 170, chamfer: 26 },
  centres: { top: [300, 137], left: [107, 284], right: [493, 284] },
  core: { centre: [300, 284], width: 120, height: 64, chamfer: 14 }
};

const POSITIONS: readonly DecisionNodePosition[] = ['top', 'left', 'right'];

const roundCoordinate = (value: number) => Number(value.toFixed(2));

const point = (x: number, y: number): SvgPoint => [
  roundCoordinate(x),
  roundCoordinate(y),
];

const middle = (first: SvgPoint, second: SvgPoint): SvgPoint => point(
  (first[0] + second[0]) / 2,
  (first[1] + second[1]) / 2
);

const toClipPath = (points: readonly SvgPoint[]) => (
  `polygon(${points.map(([x, y]) => `${roundCoordinate(x * 100)}% ${roundCoordinate(y * 100)}%`).join(', ')})`
);

interface Shape {
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly chamfer: number;
}

/** An outline brought to the size of the viewBox. */
const shapeOf = ({ width, height, chamfer }: Outline, scale: number): Shape => ({
  halfWidth: (width * scale) / 2,
  halfHeight: (height * scale) / 2,
  chamfer: Math.min(chamfer * scale, (width * scale) / 2, (height * scale) / 2)
});

/**
 * The corners of an octagon, clockwise from the top-left one and relative to
 * its centre: top-left, top-right, right-top, right-bottom, bottom-right,
 * bottom-left, left-bottom, left-top.
 */
const corners = ({ halfWidth, halfHeight, chamfer }: Shape): SvgPoint[] => [
  [-halfWidth + chamfer, -halfHeight], [halfWidth - chamfer, -halfHeight],
  [halfWidth, -halfHeight + chamfer], [halfWidth, halfHeight - chamfer],
  [halfWidth - chamfer, halfHeight], [-halfWidth + chamfer, halfHeight],
  [-halfWidth, halfHeight - chamfer], [-halfWidth, -halfHeight + chamfer]
];

export function createDecisionNetworkLayout(
  metrics: DecisionNetworkMetrics = DEFAULT_DECISION_NETWORK_METRICS,
): DecisionNetworkLayout {
  // The metrics are written on the grid; the viewBox only scales the whole figure.
  const scale = metrics.viewBox.width / GRID.width;
  const frames = Object.fromEntries(POSITIONS.map((position) => {
    const centre = metrics.centres[position];
    const shape = shapeOf({ centre, ...metrics.frame }, scale);
    const relative = corners(shape);
    return [position, {
      position,
      box: {
        x: roundCoordinate(centre[0] * scale - shape.halfWidth),
        y: roundCoordinate(centre[1] * scale - shape.halfHeight),
        width: roundCoordinate(shape.halfWidth * 2),
        height: roundCoordinate(shape.halfHeight * 2)
      },
      points: relative.map(([x, y]) => point(centre[0] * scale + x, centre[1] * scale + y)),
      // Percentages of the frame's own box, which is what a clip-path on HTML content needs.
      clipPath: toClipPath(relative.map(([x, y]) => [x / (shape.halfWidth * 2) + 0.5, y / (shape.halfHeight * 2) + 0.5]))
    }];
  })) as unknown as DecisionNetworkLayout['frames'];
  const coreShape = shapeOf(metrics.core, scale);
  const corePoints = corners(coreShape).map(([x, y]) => point(metrics.core.centre[0] * scale + x, metrics.core.centre[1] * scale + y));

  return {
    viewBox: metrics.viewBox,
    frames,
    core: { centre: point(metrics.core.centre[0] * scale, metrics.core.centre[1] * scale), points: corePoints },
    connectors: [
      // Each link is the short way from the middle of a core edge to the middle of the frame edge facing it.
      { id: 'top', start: middle(corePoints[0], corePoints[1]), end: middle(frames.top.points[5], frames.top.points[4]) },
      { id: 'left', start: middle(corePoints[7], corePoints[6]), end: middle(frames.left.points[2], frames.left.points[3]) },
      { id: 'right', start: middle(corePoints[2], corePoints[3]), end: middle(frames.right.points[6], frames.right.points[7]) }
    ]
  };
}

export const DECISION_NETWORK_LAYOUT = createDecisionNetworkLayout();

export function toSvgPoints(points: readonly SvgPoint[]) {
  return points.map(([x, y]) => `${x},${y}`).join(' ');
}

const toClosedSvgPath = (points: readonly SvgPoint[]) => (
  points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join('') + 'Z'
);

const toOpenSvgPath = (points: readonly SvgPoint[]) => (
  points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join('')
);

export function toDecisionNetworkFramePath(layout: DecisionNetworkLayout) {
  return Object.values(layout.frames).map((frame) => toClosedSvgPath(frame.points)).join('');
}

export function toDecisionNetworkCorePath(layout: DecisionNetworkLayout) {
  return toClosedSvgPath(layout.core.points);
}

export function toDecisionNetworkConnectorPath(layout: DecisionNetworkLayout) {
  return layout.connectors.map(({ start, end }) => toOpenSvgPath([start, end])).join('');
}

export function toDecisionNetworkTopologyPath(layout: DecisionNetworkLayout) {
  return toDecisionNetworkFramePath(layout) + toDecisionNetworkCorePath(layout) + toDecisionNetworkConnectorPath(layout);
}

const toPercent = (value: number, total: number) => `${roundCoordinate((value / total) * 100)}%`;

export function toDecisionNetworkCssVariables(layout: DecisionNetworkLayout) {
  const variables: Record<string, string> = {};

  for (const frame of Object.values(layout.frames)) {
    const prefix = `--decision-node-${frame.position}`;
    variables[`${prefix}-x`] = toPercent(frame.box.x, layout.viewBox.width);
    variables[`${prefix}-y`] = toPercent(frame.box.y, layout.viewBox.height);
    variables[`${prefix}-width`] = toPercent(frame.box.width, layout.viewBox.width);
    variables[`${prefix}-height`] = toPercent(frame.box.height, layout.viewBox.height);
    variables[`${prefix}-clip`] = frame.clipPath;
  }

  variables['--decision-core-x'] = toPercent(layout.core.centre[0], layout.viewBox.width);
  variables['--decision-core-y'] = toPercent(layout.core.centre[1], layout.viewBox.height);

  return variables;
}
