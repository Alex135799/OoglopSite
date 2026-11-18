import { Position, getSmoothStepPath } from '@xyflow/react';
import type { SupplyLineModel } from '../domain/types';
import { anchorFor, laneCenterFor, routeEdges, type Anchor } from './edgeRouting';
import {
  segmentsCross,
  type ControlSide,
  type ControlSideCost,
  type ControlSideRoute,
  type ControlSideScorer,
  type GraphEdge,
} from './lineGraphLayout';

export interface ControlSideWeights {
  bend: number;
  continuationBend: number;
  crossing: number;
  length: number;
  overlap: number;
}

export const DEFAULT_CONTROL_SIDE_WEIGHTS: ControlSideWeights = {
  bend: 1,
  continuationBend: 4,
  crossing: 2,
  length: 0.001,
  overlap: 0.1,
};

interface Point {
  x: number;
  y: number;
}

interface Segment {
  id: string;
  a: Point;
  b: Point;
}

type UnitBounds = Map<
  string,
  { x: number; y: number; width: number; height: number }
>;

const parsePoint = (command: string): Point | undefined => {
  const values = command.match(/-?\d+(?:\.\d+)?/g);
  if (!values || values.length < 2) return undefined;
  return { x: Number(values[0]), y: Number(values[1]) };
};

const directionOf = (a: Point, b: Point): string => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'down' : 'up';
};

export const countPathBends = (path: string): number => {
  const commands = path.match(/[MLQ][^MLQ]*/g) ?? [];
  const roundedCorners = commands.filter((command) => command.startsWith('Q')).length;
  if (roundedCorners > 0) return roundedCorners;

  const points = commands
    .filter((command) => command.startsWith('M') || command.startsWith('L'))
    .map(parsePoint)
    .filter((point): point is Point => point !== undefined);
  const distinct = points.filter(
    (point, index) =>
      index === 0 ||
      Math.abs(point.x - points[index - 1].x) > 0.001 ||
      Math.abs(point.y - points[index - 1].y) > 0.001,
  );
  if (distinct.length < 3) return 0;

  let bends = 0;
  let previous = directionOf(distinct[0], distinct[1]);
  for (let index = 1; index < distinct.length - 1; index += 1) {
    const next = directionOf(distinct[index], distinct[index + 1]);
    if (next !== previous) bends += 1;
    previous = next;
  }
  return bends;
};

const isSameSideTurnAround = (source: Anchor, target: Anchor): boolean =>
  source.side === target.side;

const isLaneDetour = (
  source: Anchor,
  target: Anchor,
  centerX: number | undefined,
  centerY: number | undefined,
): boolean => {
  if (!source.vertical && !target.vertical && centerX !== undefined) {
    return (
      centerX < Math.min(source.x, target.x) - 0.5 ||
      centerX > Math.max(source.x, target.x) + 0.5
    );
  }
  if (source.vertical && target.vertical && centerY !== undefined) {
    return (
      centerY < Math.min(source.y, target.y) - 0.5 ||
      centerY > Math.max(source.y, target.y) + 0.5
    );
  }
  return false;
};

interface PathSegment {
  edgeId: string;
  a: Point;
  b: Point;
}

const pathPoints = (path: string): Point[] => {
  const commands = path.match(/[MLQ][^MLQ]*/g) ?? [];
  const points: Point[] = [];
  for (const command of commands) {
    const values = command.match(/-?\d+(?:\.\d+)?/g);
    if (!values || values.length < 2) continue;
    const point = {
      x: Number(values[values.length - 2]),
      y: Number(values[values.length - 1]),
    };
    const previous = points[points.length - 1];
    if (!previous || Math.abs(point.x - previous.x) > 0.001 || Math.abs(point.y - previous.y) > 0.001) {
      points.push(point);
    }
  }
  return points;
};

const pathSegments = (path: string, edgeId: string): PathSegment[] => {
  const points = pathPoints(path);
  const segments: PathSegment[] = [];
  for (let index = 1; index < points.length; index += 1) {
    segments.push({ edgeId, a: points[index - 1], b: points[index] });
  }
  return segments;
};

const segmentOverlap = (first: PathSegment, second: PathSegment): number => {
  if (first.edgeId === second.edgeId) return 0;
  const firstHorizontal = Math.abs(first.a.y - first.b.y) < 0.5;
  const secondHorizontal = Math.abs(second.a.y - second.b.y) < 0.5;
  if (
    firstHorizontal &&
    secondHorizontal &&
    Math.abs(first.a.y - second.a.y) < 0.5
  ) {
    return Math.max(
      0,
      Math.min(Math.max(first.a.x, first.b.x), Math.max(second.a.x, second.b.x)) -
        Math.max(Math.min(first.a.x, first.b.x), Math.min(second.a.x, second.b.x)),
    );
  }
  const firstVertical = Math.abs(first.a.x - first.b.x) < 0.5;
  const secondVertical = Math.abs(second.a.x - second.b.x) < 0.5;
  if (firstVertical && secondVertical && Math.abs(first.a.x - second.a.x) < 0.5) {
    return Math.max(
      0,
      Math.min(Math.max(first.a.y, first.b.y), Math.max(second.a.y, second.b.y)) -
        Math.max(Math.min(first.a.y, first.b.y), Math.min(second.a.y, second.b.y)),
    );
  }
  return 0;
};

export const pathOverlapLength = (first: string, second: string): number => {
  const firstSegments = pathSegments(first, 'first');
  const secondSegments = pathSegments(second, 'second');
  let total = 0;
  for (const a of firstSegments) {
    for (const b of secondSegments) {
      total += segmentOverlap(a, b);
    }
  }
  return total;
};

const positionForSide = (side: ControlSide): Position => {
  switch (side) {
    case 'left':
      return Position.Left;
    case 'right':
      return Position.Right;
    case 'top':
      return Position.Top;
    case 'bottom':
      return Position.Bottom;
  }
};

const isContinuation = (
  line: SupplyLineModel,
  edge: GraphEdge,
  controlId: string,
): boolean => {
  const otherId = edge.from === controlId ? edge.to : edge.from;
  return line.nodes[otherId]?.type === 'control';
};

interface RoutedEdge {
  edge: GraphEdge;
  source: Anchor;
  target: Anchor;
  route?: ControlSideRoute;
  path: string;
  segments: PathSegment[];
}

const routedEdge = (
  line: SupplyLineModel,
  edge: GraphEdge,
  positions: Map<string, Point>,
  heights: Map<string, number>,
  sides: Map<string, ControlSide>,
  routes: ReadonlyMap<string, ControlSideRoute>,
): RoutedEdge | undefined => {
  const source = anchorFor(line, edge, edge.from, 'from', positions, heights, sides);
  const target = anchorFor(line, edge, edge.to, 'to', positions, heights, sides);
  if (!source || !target) return undefined;
  const baseRoute = routes.get(edge.id);
  const route =
    baseRoute && baseRoute.laneIndex !== undefined
      ? laneCenterFor(source, target, baseRoute.laneIndex)
      : baseRoute;
  const [path] = getSmoothStepPath({
    sourceX: source.x,
    sourceY: source.y,
    targetX: target.x,
    targetY: target.y,
    sourcePosition: positionForSide(source.side),
    targetPosition: positionForSide(target.side),
    borderRadius: 8,
    centerX: route?.centerX ?? (source.x + target.x) / 2,
    centerY: route?.centerY ?? (source.y + target.y) / 2,
  });
  return {
    edge,
    source,
    target,
    route,
    path,
    segments: pathSegments(path, edge.id),
  };
};

export const findOverlappingControls = (
  line: SupplyLineModel,
  edges: GraphEdge[],
  positions: Map<string, Point>,
  heights: Map<string, number>,
  sides: Map<string, ControlSide>,
  unitOf: Map<string, string>,
  unitBounds: UnitBounds,
): Set<string> => {
  const routes = routeEdges(
    line,
    edges,
    positions,
    heights,
    sides,
    unitOf,
    unitBounds,
  ).routes;
  const byControl = new Map<string, PathSegment[]>();
  for (const edge of edges) {
    const routed = routedEdge(line, edge, positions, heights, sides, routes);
    if (!routed) continue;
    for (const nodeId of [edge.from, edge.to]) {
      if (line.nodes[nodeId]?.type !== 'control') continue;
      const list = byControl.get(nodeId) ?? [];
      list.push(...routed.segments);
      byControl.set(nodeId, list);
    }
  }
  const result = new Set<string>();
  for (const [controlId, controlSegments] of byControl) {
    let overlap = 0;
    for (let first = 0; first < controlSegments.length; first += 1) {
      for (let second = first + 1; second < controlSegments.length; second += 1) {
        overlap += segmentOverlap(controlSegments[first], controlSegments[second]);
      }
    }
    if (overlap > 0.5) result.add(controlId);
  }
  return result;
};

export const createControlSideScorer = (
  line: SupplyLineModel,
  edges: GraphEdge[],
  positions: Map<string, Point>,
  heights: Map<string, number>,
  unitOf: Map<string, string>,
  unitBounds: UnitBounds,
  weights: ControlSideWeights = DEFAULT_CONTROL_SIDE_WEIGHTS,
): ControlSideScorer => (sides, focusEdges, suppliedRoutes) => {
  const routes = suppliedRoutes ?? routeEdges(
    line,
    edges,
    positions,
    heights,
    sides,
    unitOf,
    unitBounds,
  ).routes;
  const segments: Segment[] = [];
  const routedSegments: PathSegment[] = [];
  const focusIds = focusEdges
    ? new Set(focusEdges.map((edge) => edge.id))
    : undefined;
  let bends = 0;
  let weightedBends = 0;
  let length = 0;

  for (const edge of edges) {
    const routed = routedEdge(line, edge, positions, heights, sides, routes);
    if (!routed) continue;
    const { source, target, route, path } = routed;
    segments.push({
      id: edge.id,
      a: { x: source.x, y: source.y },
      b: { x: target.x, y: target.y },
    });
    if (focusIds && !focusIds.has(edge.id)) continue;
    routedSegments.push(...routed.segments);
    const rawBends = countPathBends(path);
    const turnAround =
      isSameSideTurnAround(source, target) ||
      isLaneDetour(source, target, route?.centerX, route?.centerY);
    const edgeBends = turnAround ? Math.max(3, rawBends) : rawBends;
    const controlId =
      line.nodes[edge.from]?.type === 'control'
        ? edge.from
        : line.nodes[edge.to]?.type === 'control'
          ? edge.to
          : undefined;
    const bendWeight =
      controlId && isContinuation(line, edge, controlId)
        ? weights.continuationBend
        : weights.bend;

    bends += edgeBends;
    weightedBends += edgeBends * bendWeight;
    length += Math.abs(target.x - source.x) + Math.abs(target.y - source.y);
  }

  let crossings = 0;
  if (focusIds) {
    const focused = segments.filter((segment) => focusIds.has(segment.id));
    const fixed = segments.filter((segment) => !focusIds.has(segment.id));
    for (const segment of focused) {
      for (const other of fixed) {
        if (segmentsCross(segment.a, segment.b, other.a, other.b)) {
          crossings += 1;
        }
      }
    }
    for (let first = 0; first < focused.length; first += 1) {
      for (let second = first + 1; second < focused.length; second += 1) {
        if (
          segmentsCross(
            focused[first].a,
            focused[first].b,
            focused[second].a,
            focused[second].b,
          )
        ) {
          crossings += 1;
        }
      }
    }
  } else {
    for (let first = 0; first < segments.length; first += 1) {
      for (let second = first + 1; second < segments.length; second += 1) {
        if (
          segmentsCross(
            segments[first].a,
            segments[first].b,
            segments[second].a,
            segments[second].b,
          )
        ) {
          crossings += 1;
        }
      }
    }
  }

  let overlapLength = 0;
  for (let first = 0; first < routedSegments.length; first += 1) {
    for (let second = first + 1; second < routedSegments.length; second += 1) {
      overlapLength += segmentOverlap(routedSegments[first], routedSegments[second]);
    }
  }

  const cost =
    weightedBends +
    weights.crossing * crossings +
    weights.length * length +
    weights.overlap * overlapLength;
  const result: ControlSideCost = {
    cost,
    bends,
    weightedBends,
    crossings,
    length,
    overlapLength,
  };
  return result;
};
