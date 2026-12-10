/*
 * Copyright (C) 2026 SEELE0
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * License: https://www.gnu.org/licenses/agpl-3.0.html
 * Modified by DouyuShinyruo in 2026-12: the settled verdict has a place of its own in every layout, and so has
 * the block where the commander rules on it; the portrait picture is taller to hold both.
 */
import type { AgentId } from '../../domain/decision';

export type SvgPoint = readonly [x: number, y: number];

export interface SvgBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface TextPlacement {
  readonly anchor: SvgPoint;
  readonly length: number;
}

export interface AgentModuleLayout {
  readonly id: 'balthasar' | 'casper' | 'melchior';
  readonly agentId: AgentId;
  readonly name: string;
  readonly frame: readonly SvgPoint[];
  readonly sharedCoreBoundary: readonly SvgPoint[];
  readonly namePlacement: TextPlacement;
  readonly voteBox: SvgBox;
  readonly votePlacement: TextPlacement;
}

export interface MagiNetworkMetrics {
  readonly canvasWidth: number;
  readonly centerOffset: number;
  readonly top: number;
  readonly upperWidth: number;
  readonly upperSideHeight: number;
  readonly upperChamferWidth: number;
  readonly upperChamferHeight: number;
  readonly hubShoulderWidth: number;
  readonly hubTopToShoulder: number;
  readonly hubShoulderToNeck: number;
  readonly hubNeckWidth: number;
  readonly hubNeckHeight: number;
  readonly lowerPairWidth: number;
  readonly lowerHeight: number;
  readonly diagonalConnectorWidth: number;
  readonly lowerConnectorWidth: number;
}

export interface MagiNetworkLayout {
  readonly agents: readonly AgentModuleLayout[];
  readonly hub: readonly SvgPoint[];
  readonly diagonalConnectors: readonly {
    readonly id: 'left' | 'right';
    readonly points: readonly SvgPoint[];
  }[];
  readonly lowerConnector: {
    readonly start: SvgPoint;
    readonly end: SvgPoint;
    readonly width: number;
  };
  readonly label: TextPlacement;
}

export type AnimeOriginalLayoutMode = 'portrait' | 'portrait-wide' | 'landscape';

export interface AnimeOriginalVerdictPlacement {
  /** Baseline of the verdict label. */
  readonly anchor: SvgPoint;
  /** 'start' runs right from the anchor, 'middle' centres the line on it. */
  readonly align: 'start' | 'middle';
  /** How far the longest line may reach; a longer line is set a little smaller, then squeezed, then cut. */
  readonly width: number;
}

export interface AnimeOriginalRulingPlacement {
  /** Top left corner of the block. */
  readonly origin: SvgPoint;
  readonly width: number;
  /** Whether the lines of the block start at its left edge or centre on it. */
  readonly align: 'start' | 'middle';
  /** How many lines its sentence is given: one under the modules, where the block is wide; two in the narrow column. */
  readonly captionLines: 1 | 2;
  /** How tall a button is. A phone shows the picture small, so there a button takes more of its units. */
  readonly buttonHeight: number;
}

export interface AnimeOriginalPanelPlacement {
  readonly origin: SvgPoint;
  readonly width: number;
  readonly height: number;
}

export interface AnimeOriginalInformationLayout {
  readonly preserveAspectRatio: 'xMinYMin meet' | 'xMidYMid meet';
  readonly connectionPreserveAspectRatio: 'xMaxYMin meet' | 'xMidYMid meet';
  readonly leftCalibrationPreserveAspectRatio: 'xMinYMin meet' | 'xMinYMid meet';
  readonly rightCalibrationPreserveAspectRatio: 'xMaxYMin meet' | 'xMaxYMid meet';
  readonly header: AnimeOriginalPanelPlacement;
  readonly motion: AnimeOriginalPanelPlacement;
  readonly systemData: AnimeOriginalPanelPlacement;
  readonly connectionData: AnimeOriginalPanelPlacement;
}

export type MagiNetworkState = 'compose' | 'active';

export interface MagiNetworkTransform {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

export interface MagiNetworkPosition extends MagiNetworkTransform {
  readonly activeYOffset: number;
}

export interface AnimeOriginalLayoutPreset {
  readonly viewBox: {
    readonly width: number;
    readonly height: number;
  };
  readonly network: MagiNetworkPosition;
  readonly information: AnimeOriginalInformationLayout;
  /** Where the settled verdict is written. */
  readonly verdict: AnimeOriginalVerdictPlacement;
  /** Where the commander rules on a verdict of review. */
  readonly ruling: AnimeOriginalRulingPlacement;
}

/**
 * The portrait picture is 1040 high. Its first 960 hold everything the film shows. The verdict waits under the
 * modules, and the last 80 hold the block where the commander rules when the verdict is review. The block could
 * not go anywhere else: under the picture a tablet on its side has no screen to spare, and beside the result
 * panel the room is a narrow L around the top module.
 */
export const TERMINAL_VIEWBOX = {
  width: 720,
  height: 1040,
} as const;

const PORTRAIT_NETWORK_POSITION: MagiNetworkPosition = {
  x: 0,
  y: -25,
  scale: 1,
  activeYOffset: -56,
};

const PORTRAIT_CONNECTION_DATA: AnimeOriginalPanelPlacement = {
  origin: [TERMINAL_VIEWBOX.width - 24 - 153, 290],
  width: 153,
  height: 230,
};

/**
 * Below the lower modules once the network has moved up for a result, centred on them.
 * 350 is the middle of the network (720 / 2 - 10). Its lowest edge is at 819 when it is active:
 * 900 in its own frame, moved up 25 + 56. The label starts 24 under that.
 */
const PORTRAIT_VERDICT: AnimeOriginalVerdictPlacement = {
  anchor: [350, 875],
  align: 'middle',
  width: 600,
};

/** Under the verdict, as wide as it is: a sentence on one line, and the two choices side by side. */
const PORTRAIT_RULING: AnimeOriginalRulingPlacement = {
  origin: [PORTRAIT_VERDICT.anchor[0] - PORTRAIT_VERDICT.width / 2, 920],
  width: PORTRAIT_VERDICT.width,
  align: 'middle',
  captionLines: 1,
  buttonHeight: 74,
};

export function resolveMagiNetworkPosition(
  position: MagiNetworkPosition,
  state: MagiNetworkState,
): MagiNetworkTransform {
  return {
    x: position.x,
    y: position.y + (state === 'active' ? position.activeYOffset : 0),
    scale: position.scale,
  };
}

export function toMagiNetworkTransform(transform: MagiNetworkTransform) {
  return `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`;
}

export const ANIME_ORIGINAL_LAYOUT_PRESETS: Record<AnimeOriginalLayoutMode, AnimeOriginalLayoutPreset> = {
  portrait: {
    viewBox: TERMINAL_VIEWBOX,
    network: PORTRAIT_NETWORK_POSITION,
    information: {
      preserveAspectRatio: 'xMinYMin meet',
      connectionPreserveAspectRatio: 'xMaxYMin meet',
      leftCalibrationPreserveAspectRatio: 'xMinYMin meet',
      rightCalibrationPreserveAspectRatio: 'xMaxYMin meet',
      header: { origin: [22, 30], width: 326, height: 71 },
      motion: { origin: [22, 111], width: 387, height: 83 },
      systemData: { origin: [22, 225], width: 150, height: 234 },
      connectionData: PORTRAIT_CONNECTION_DATA,
    },
    verdict: PORTRAIT_VERDICT,
    ruling: PORTRAIT_RULING,
  },
  'portrait-wide': {
    viewBox: TERMINAL_VIEWBOX,
    network: PORTRAIT_NETWORK_POSITION,
    information: {
      preserveAspectRatio: 'xMinYMin meet',
      connectionPreserveAspectRatio: 'xMaxYMin meet',
      leftCalibrationPreserveAspectRatio: 'xMinYMin meet',
      rightCalibrationPreserveAspectRatio: 'xMaxYMin meet',
      header: { origin: [22, 30], width: 326, height: 71 },
      motion: { origin: [22, 111], width: 387, height: 83 },
      systemData: { origin: [22, 225], width: 150, height: 234 },
      connectionData: PORTRAIT_CONNECTION_DATA,
    },
    verdict: PORTRAIT_VERDICT,
    ruling: PORTRAIT_RULING,
  },
  landscape: {
    viewBox: { width: 1440, height: 720 },
    network: {
      x: 370,
      y: -191,
      scale: 1,
      activeYOffset: -51,
    },
    information: {
      preserveAspectRatio: 'xMidYMid meet',
      connectionPreserveAspectRatio: 'xMidYMid meet',
      leftCalibrationPreserveAspectRatio: 'xMinYMid meet',
      rightCalibrationPreserveAspectRatio: 'xMaxYMid meet',
      header: { origin: [28, 24], width: 326, height: 71 },
      motion: { origin: [1025, 24], width: 387, height: 83 },
      systemData: { origin: [28, 131], width: 150, height: 234 },
      connectionData: { origin: [1100, 400], width: 153, height: 230 },
    },
    // Under the result panel, flush with the text inside it. The panel ends at 107; the label starts 28 under that.
    verdict: {
      anchor: [1025 + 28, 167],
      align: 'start',
      width: 387 - 28,
    },
    // Under the verdict, in the same column. The sentence takes two lines there, and the choices are shorter.
    ruling: {
      origin: [1025 + 28, 221],
      width: 387 - 28,
      align: 'start',
      captionLines: 2,
      buttonHeight: 58,
    },
  },
};

export const TERMINAL_MODULE_LAYOUT = {
  header: {
    width: 326,
    height: 71,
    radius: 10,
    contentInset: 13,
    frameInset: 0,
    accessValueOffset: 159,
    dividerOffset: 32,
    firstBaseline: 25,
    secondBaseline: 66,
  },
  motion: {
    railWidth: 7,
    railHeight: 83,
    railRadius: 0,
    railGap: 5,
    contentInset: 28,
    contentWidth: 329,
    firstBaseline: 37,
    secondBaseline: 77,
    width: 387,
  },
  systemData: {
    lineHeight: 26,
  },
  verdict: {
    // The line that explains the verdict sits this far under its label.
    detailLineOffset: 30,
  },
  ruling: {
    inset: 12,
    // The first line of the block starts this far under its top, and a second one this far under the first.
    firstBaseline: 24,
    lineGap: 24,
    // The buttons start this far under the last line.
    buttonOffset: 10,
    buttonGap: 12,
    // In the narrow column the way out of choosing again is a short button of this width, under the choices.
    wayOutWidth: 96,
  },
} as const;

/** How tall the ruling block is with so many lines of text over its buttons. */
export function rulingBlockHeight(placement: AnimeOriginalRulingPlacement, lines = placement.captionLines): number {
  const layout = TERMINAL_MODULE_LAYOUT.ruling;
  return layout.firstBaseline + (lines - 1) * layout.lineGap + layout.buttonOffset + placement.buttonHeight + layout.inset;
}

export const DEFAULT_MAGI_NETWORK_METRICS: MagiNetworkMetrics = {
  canvasWidth: TERMINAL_VIEWBOX.width,
  centerOffset: -10,
  top: 292,
  upperWidth: 330,
  upperSideHeight: 184,
  upperChamferWidth: 95,
  upperChamferHeight: 94,
  hubShoulderWidth: 230,
  hubTopToShoulder: 55,
  hubShoulderToNeck: 85,
  hubNeckWidth: 40,
  hubNeckHeight: 20,
  lowerPairWidth: 630,
  lowerHeight: 275,
  diagonalConnectorWidth: 14,
  lowerConnectorWidth: 17,
};

const roundCoordinate = (value: number) => Number(value.toFixed(2));

const point = (x: number, y: number): SvgPoint => [
  roundCoordinate(x),
  roundCoordinate(y),
];

const intersectLines = (
  [lineAX, lineAY]: SvgPoint,
  [lineBX, lineBY]: SvgPoint,
  [edgeAX, edgeAY]: SvgPoint,
  [edgeBX, edgeBY]: SvgPoint,
): SvgPoint => {
  const lineDeltaX = lineBX - lineAX;
  const lineDeltaY = lineBY - lineAY;
  const edgeDeltaX = edgeBX - edgeAX;
  const edgeDeltaY = edgeBY - edgeAY;
  const cross = lineDeltaX * edgeDeltaY - lineDeltaY * edgeDeltaX;

  if (Math.abs(cross) < Number.EPSILON) {
    throw new Error('Connector edge cannot be parallel to its terminal border.');
  }

  const edgeOffsetX = edgeAX - lineAX;
  const edgeOffsetY = edgeAY - lineAY;
  const lineRatio = (edgeOffsetX * edgeDeltaY - edgeOffsetY * edgeDeltaX) / cross;

  return point(
    lineAX + lineRatio * lineDeltaX,
    lineAY + lineRatio * lineDeltaY,
  );
};

const createBorderFusedConnector = (
  [startX, startY]: SvgPoint,
  [endX, endY]: SvgPoint,
  width: number,
  edges: {
    readonly startPositive: SvgPoint;
    readonly startNegative: SvgPoint;
    readonly endPositive: SvgPoint;
    readonly endNegative: SvgPoint;
  },
): readonly SvgPoint[] => {
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const length = Math.hypot(deltaX, deltaY);
  const offsetX = (-deltaY / length) * (width / 2);
  const offsetY = (deltaX / length) * (width / 2);
  const positiveStart = point(startX + offsetX, startY + offsetY);
  const positiveEnd = point(endX + offsetX, endY + offsetY);
  const negativeStart = point(startX - offsetX, startY - offsetY);
  const negativeEnd = point(endX - offsetX, endY - offsetY);

  return [
    point(startX, startY),
    intersectLines(positiveStart, positiveEnd, point(startX, startY), edges.startPositive),
    intersectLines(positiveStart, positiveEnd, point(endX, endY), edges.endPositive),
    point(endX, endY),
    intersectLines(negativeStart, negativeEnd, point(endX, endY), edges.endNegative),
    intersectLines(negativeStart, negativeEnd, point(startX, startY), edges.startNegative),
  ];
};

export const createMagiNetworkLayout = (
  metrics: MagiNetworkMetrics = DEFAULT_MAGI_NETWORK_METRICS,
): MagiNetworkLayout => {
  const centerX = metrics.canvasWidth / 2 + metrics.centerOffset;
  const upperOuterHalf = metrics.upperWidth / 2;
  const hubTopHalf = upperOuterHalf - metrics.upperChamferWidth;
  const hubShoulderHalf = metrics.hubShoulderWidth / 2;
  const hubNeckHalf = metrics.hubNeckWidth / 2;
  const lowerPairHalf = metrics.lowerPairWidth / 2;

  const upperSideBottom = metrics.top + metrics.upperSideHeight;
  const hubTopY = upperSideBottom + metrics.upperChamferHeight;
  const hubShoulderY = hubTopY + metrics.hubTopToShoulder;
  const hubNeckTopY = hubShoulderY + metrics.hubShoulderToNeck;
  const hubNeckBottomY = hubNeckTopY + metrics.hubNeckHeight;
  const lowerBottomY = hubShoulderY + metrics.lowerHeight;

  const upperOuterLeft = point(centerX - upperOuterHalf, metrics.top);
  const upperOuterRight = point(centerX + upperOuterHalf, metrics.top);
  const upperChamferLeft = point(centerX - upperOuterHalf, upperSideBottom);
  const upperChamferRight = point(centerX + upperOuterHalf, upperSideBottom);
  const hubTopLeft = point(centerX - hubTopHalf, hubTopY);
  const hubTopRight = point(centerX + hubTopHalf, hubTopY);
  const hubShoulderLeft = point(centerX - hubShoulderHalf, hubShoulderY);
  const hubShoulderRight = point(centerX + hubShoulderHalf, hubShoulderY);
  const hubNeckTopLeft = point(centerX - hubNeckHalf, hubNeckTopY);
  const hubNeckTopRight = point(centerX + hubNeckHalf, hubNeckTopY);
  const hubNeckBottomLeft = point(centerX - hubNeckHalf, hubNeckBottomY);
  const hubNeckBottomRight = point(centerX + hubNeckHalf, hubNeckBottomY);
  const lowerOuterLeft = point(centerX - lowerPairHalf, hubShoulderY);
  const lowerOuterRight = point(centerX + lowerPairHalf, hubShoulderY);

  const upperFrame = [
    hubTopLeft,
    upperChamferLeft,
    upperOuterLeft,
    upperOuterRight,
    upperChamferRight,
    hubTopRight,
  ] as const;

  const leftFrame = [
    hubShoulderLeft,
    lowerOuterLeft,
    point(lowerOuterLeft[0], lowerBottomY),
    point(hubNeckBottomLeft[0], lowerBottomY),
    hubNeckBottomLeft,
  ] as const;

  const rightFrame = [
    hubShoulderRight,
    lowerOuterRight,
    point(lowerOuterRight[0], lowerBottomY),
    point(hubNeckBottomRight[0], lowerBottomY),
    hubNeckBottomRight,
  ] as const;

  const hub = [
    hubTopLeft,
    hubTopRight,
    hubShoulderRight,
    hubNeckTopRight,
    hubNeckBottomRight,
    hubNeckBottomLeft,
    hubNeckTopLeft,
    hubShoulderLeft,
  ] as const;

  const voteWidth = 174;
  const voteTextLength = 132;

  return {
    agents: [
      {
        id: 'balthasar',
        agentId: 'BALTHASAR-2',
        name: 'BALTHASAR:2',
        frame: upperFrame,
        sharedCoreBoundary: [hubTopLeft, hubTopRight],
        namePlacement: {
          anchor: point(centerX, metrics.top + 84),
          length: 302,
        },
        voteBox: {
          x: centerX - voteWidth / 2,
          y: metrics.top + 126,
          width: voteWidth,
          height: 90,
        },
        votePlacement: {
          anchor: point(centerX, metrics.top + 198),
          length: 128,
        },
      },
      {
        id: 'casper',
        agentId: 'CASPER-3',
        name: 'CASPER:3',
        frame: leftFrame,
        sharedCoreBoundary: [hubShoulderLeft, hubNeckTopLeft, hubNeckBottomLeft],
        namePlacement: {
          anchor: point(centerX - 169, hubShoulderY + 239),
          length: 268,
        },
        voteBox: {
          x: centerX - 175 - voteWidth / 2,
          y: hubShoulderY + 57,
          width: voteWidth,
          height: 91,
        },
        votePlacement: {
          anchor: point(centerX - 175, hubShoulderY + 130),
          length: voteTextLength,
        },
      },
      {
        id: 'melchior',
        agentId: 'MELCHIOR-1',
        name: 'MELCHIOR:1',
        frame: rightFrame,
        sharedCoreBoundary: [hubShoulderRight, hubNeckTopRight, hubNeckBottomRight],
        namePlacement: {
          anchor: point(centerX + 169, hubShoulderY + 245),
          length: 268,
        },
        voteBox: {
          x: centerX + 175 - voteWidth / 2,
          y: hubShoulderY + 67,
          width: voteWidth,
          height: 91,
        },
        votePlacement: {
          anchor: point(centerX + 175, hubShoulderY + 140),
          length: voteTextLength,
        },
      },
    ],
    hub,
    diagonalConnectors: [
      {
        id: 'left',
        points: createBorderFusedConnector(
          hubTopLeft,
          hubShoulderLeft,
          metrics.diagonalConnectorWidth,
          {
            startPositive: upperChamferLeft,
            startNegative: hubTopRight,
            endPositive: lowerOuterLeft,
            endNegative: hubNeckTopLeft,
          },
        ),
      },
      {
        id: 'right',
        points: createBorderFusedConnector(
          hubTopRight,
          hubShoulderRight,
          metrics.diagonalConnectorWidth,
          {
            startPositive: hubTopLeft,
            startNegative: upperChamferRight,
            endPositive: hubNeckTopRight,
            endNegative: lowerOuterRight,
          },
        ),
      },
    ],
    lowerConnector: {
      start: hubNeckBottomLeft,
      end: hubNeckBottomRight,
      width: metrics.lowerConnectorWidth,
    },
    label: {
      anchor: point(centerX, hubShoulderY + 30),
      length: 132,
    },
  };
};

export const MAGI_NETWORK_LAYOUT = createMagiNetworkLayout();

export const toSvgPoints = (points: readonly SvgPoint[]) =>
  points.map(([x, y]) => `${x},${y}`).join(' ');

export const toSvgTranslate = ([x, y]: SvgPoint) => `translate(${x} ${y})`;
