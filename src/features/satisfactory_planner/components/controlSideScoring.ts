import { Position, getSmoothStepPath } from '@xyflow/react';
import type { SupplyLineModel } from '../domain/types';
import { anchorFor, laneCenterFor, routeEdges, type Anchor } from './edgeRouting';
import {
  type ControlConnection,
  type ControlSide,
  type ControlSideCost,
  type ControlSideRoute,
  type ControlSideScorer,
  type GraphEdge,
  controlSideKey,
  isControlCornerConnection,
} from './lineGraphLayout';
import { detectCrossingPairs } from './tierCrossings';

export const CONTROL_CORNER_BEND_PREFERENCE = 0.5;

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
  sides: Map<string, ControlConnection>,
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
  sides: Map<string, ControlConnection>,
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
  const routedEdges: RoutedEdge[] = [];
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
    routedEdges.push(routed);
    const { source, target, route, path } = routed;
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
    const diagonalControlEndpoints = [edge.from, edge.to].filter((id) => {
      if (line.nodes[id]?.type !== 'control') return false;
      const connection = sides.get(controlSideKey(edge.id, id));
      return connection !== undefined && !isControlCornerConnection(connection);
    }).length;

    bends += edgeBends;
    weightedBends +=
      edgeBends * bendWeight +
      diagonalControlEndpoints * CONTROL_CORNER_BEND_PREFERENCE;
    length += Math.abs(target.x - source.x) + Math.abs(target.y - source.y);
  }

  let crossings = 0;
  for (let first = 0; first < routedEdges.length; first += 1) {
    for (let second = first + 1; second < routedEdges.length; second += 1) {
      const a = routedEdges[first];
      const b = routedEdges[second];
      if (focusIds && !focusIds.has(a.edge.id) && !focusIds.has(b.edge.id)) continue;
      crossings += detectCrossingPairs(
        [...a.segments, ...b.segments].map((segment) => ({
          id: segment.edgeId,
          a: segment.a,
          b: segment.b,
        })),
      ).length;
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
