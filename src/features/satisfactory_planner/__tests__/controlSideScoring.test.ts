import { describe, expect, it } from 'vitest';
import {
  CONTROL_CORNER_BEND_PREFERENCE,
  countPathBends,
  createControlSideScorer,
  pathOverlapLength,
  DEFAULT_CONTROL_SIDE_WEIGHTS,
} from '../components/controlSideScoring';
import {
  CONTROL_SIZE,
  NODE_WIDTH,
  controlConnectionAnchor,
  controlSideKey,
  optimizeControlSides,
  type ControlConnection,
  type ControlSide,
  type ControlSideScorer,
  type GraphEdge,
} from '../components/lineGraphLayout';
import type {
  SupplyControlNode,
  SupplyLineModel,
  SupplyNode,
  SupplyTransformerNode,
} from '../domain/types';

const port = (id: string, itemId = 'Iron') => ({
  id,
  itemId,
  expectedRate: 30,
  actualRate: 30,
});

const sink = (id: string, x: number, y: number): SupplyTransformerNode => ({
  id,
  type: 'transformer',
  kind: 'sink',
  displayName: id,
  position: { x, y, z: 0 },
  inputs: [port(`${id}:in`)],
  outputs: [],
  clock: 1,
  boost: 0,
  shards: 0,
  expectedPower: 0,
  actualPower: 0,
  expectedPowerGeneration: 0,
  actualPowerGeneration: 0,
});

const control = (id: string, x: number, y: number): SupplyControlNode => ({
  id,
  type: 'control',
  kind: 'splitter',
  displayName: id,
  position: { x, y, z: 0 },
  itemId: 'Iron',
  inputs: [],
  outputs: [],
  expectedThroughput: 30,
  actualThroughput: 30,
});

const line = (nodes: Record<string, SupplyNode>): SupplyLineModel => ({
  id: 'line-1',
  name: 'Line',
  roots: [],
  nodes,
  summary: {
    inputs: [],
    outputs: [],
    power: {
      expectedConsumption: 0,
      actualConsumption: 0,
      expectedGeneration: 0,
      actualGeneration: 0,
    },
    bottlenecks: [],
  },
  notes: [],
  buildingIds: Object.keys(nodes),
  transportNodeIds: [],
});

const graphEdge = (id: string, from: string, to: string): GraphEdge => ({
  id,
  from,
  to,
  itemId: 'Iron',
  actualRate: 30,
  unknown: false,
  atCapacity: false,
  transportNodeIds: [],
  transportCount: 0,
});

const geometryFor = (nodes: Record<string, SupplyNode>) => {
  const positions = new Map<string, { x: number; y: number }>();
  const heights = new Map<string, number>();
  const unitOf = new Map<string, string>();
  const unitBounds = new Map<
    string,
    { x: number; y: number; width: number; height: number }
  >();
  for (const node of Object.values(nodes)) {
    const position = {
      x: node.position?.x ?? 0,
      y: node.position?.y ?? 0,
    };
    const isControl = node.type === 'control';
    const width = isControl ? CONTROL_SIZE : NODE_WIDTH;
    const height = isControl ? CONTROL_SIZE : 86;
    positions.set(node.id, position);
    heights.set(node.id, height);
    unitOf.set(node.id, `unit:${node.id}`);
    unitBounds.set(`unit:${node.id}`, { ...position, width, height });
  }
  return { positions, heights, unitOf, unitBounds };
};

const sideMap = (entries: Array<[string, ControlSide]>): Map<string, ControlSide> =>
  new Map(entries.map(([key, side]) => [key, side]));

const stubScorer = (
  score: (sides: Map<string, ControlConnection>) => number,
): ControlSideScorer => (sides) => ({
  cost: score(sides),
  bends: 0,
  weightedBends: 0,
  crossings: 0,
  length: 0,
});

describe('control side bend scoring', () => {
  it('counts rounded corners and falls back to line direction changes', () => {
    expect(countPathBends('M 0 0 L 10 0')).toBe(0);
    expect(countPathBends('M 0 0 L 10 0 Q 12 0 12 2 L 12 10')).toBe(1);
    expect(countPathBends('M 0 0 L 10 0 L 10 10')).toBe(1);
    expect(countPathBends('M 0 0 L 10 0 L 10 10 L 0 10')).toBe(2);
    expect(countPathBends('M 0 0 L 0 10 L 0 10 L 0 20 L 0 20 L 0 30')).toBe(0);
  });

  it('measures overlap between routed edge paths', () => {
    const input =
      'M427 398L447 398L538 398Q546 398 546 406L546 513L546 533';
    const output =
      'M521 558L509 558Q501 558 501 550L501 406Q501 398 509 398L685 398L705 398';
    expect(pathOverlapLength(input, output)).toBeGreaterThan(20);
    expect(
      pathOverlapLength(
        'M0 0L10 0L10 10',
        'M20 20L30 20L30 30',
      ),
    ).toBe(0);
  });

  it('counts a same-side straight turnaround as at least three bends', () => {
    const nodes = {
      S: control('S', 500, 300),
      T: control('T', 300, 300),
    };
    const edges = [graphEdge('s-t', 'S', 'T')];
    const geometry = geometryFor(nodes);
    const scorer = createControlSideScorer(
      line(nodes),
      edges,
      geometry.positions,
      geometry.heights,
      geometry.unitOf,
      geometry.unitBounds,
    );
    const score = scorer(
      sideMap([
        [controlSideKey('s-t', 'S'), 'right'],
        [controlSideKey('s-t', 'T'), 'right'],
      ]),
    );
    expect(score.bends).toBeGreaterThanOrEqual(3);
  });

  it('counts a lane detour outside the anchor span as a turnaround', () => {
    const nodes = {
      S: control('S', 500, 300),
      T: control('T', 500, 500),
    };
    const edges = [graphEdge('s-t', 'S', 'T')];
    const geometry = geometryFor(nodes);
    const scorer = createControlSideScorer(
      line(nodes),
      edges,
      geometry.positions,
      geometry.heights,
      geometry.unitOf,
      geometry.unitBounds,
    );
    const score = scorer(
      sideMap([
        [controlSideKey('s-t', 'S'), 'bottom'],
        [controlSideKey('s-t', 'T'), 'top'],
      ]),
      undefined,
      new Map([['s-t', { centerX: 520, centerY: 250 }]]),
    );
    expect(score.bends).toBeGreaterThanOrEqual(3);
  });

  it('chooses fewer bends for a three-output control', () => {
    const nodes = {
      S: control('S', 500, 300),
      A: sink('A', 900, 80),
      B: sink('B', 900, 300),
      C: sink('C', 900, 520),
    };
    const edges = [
      graphEdge('s-a', 'S', 'A'),
      graphEdge('s-b', 'S', 'B'),
      graphEdge('s-c', 'S', 'C'),
    ];
    const geometry = geometryFor(nodes);
    const scorer = createControlSideScorer(
      line(nodes),
      edges,
      geometry.positions,
      geometry.heights,
      geometry.unitOf,
      geometry.unitBounds,
    );
    const assignments: ControlSide[][] = [];
    for (const first of ['right', 'left', 'bottom', 'top'] as ControlSide[]) {
      for (const second of ['right', 'left', 'bottom', 'top'] as ControlSide[]) {
        if (second === first) continue;
        for (const third of ['right', 'left', 'bottom', 'top'] as ControlSide[]) {
          if (third === first || third === second) continue;
          assignments.push([first, second, third]);
        }
      }
    }
    const scored = assignments.map(([a, b, c]) => {
      const sides = sideMap([
        [controlSideKey('s-a', 'S'), a],
        [controlSideKey('s-b', 'S'), b],
        [controlSideKey('s-c', 'S'), c],
      ]);
      return { assignment: [a, b, c] as ControlSide[], score: scorer(sides) };
    });
    const best = scored.reduce((current, candidate) =>
      candidate.score.cost < current.score.cost ? candidate : current,
    );
    const worst = scored.reduce((current, candidate) =>
      candidate.score.cost > current.score.cost ? candidate : current,
    );
    expect(best.score.cost).toBeLessThan(worst.score.cost);
    expect(best.score.bends).toBeLessThan(worst.score.bends);
    expect(best.score.cost).toBeCloseTo(
      best.score.weightedBends +
        DEFAULT_CONTROL_SIDE_WEIGHTS.crossing * best.score.crossings +
        DEFAULT_CONTROL_SIDE_WEIGHTS.length * best.score.length,
    );
  });

  it('forces a single in/out continuation pair onto opposite sides', () => {
    const nodes = {
      IN: control('IN', 100, 300),
      C: control('C', 500, 300),
      OUT: control('OUT', 900, 300),
      T: sink('T', 500, 700),
    };
    const edges = [
      graphEdge('in', 'IN', 'C'),
      graphEdge('out', 'C', 'OUT'),
      graphEdge('tap', 'C', 'T'),
    ];
    const geometry = geometryFor(nodes);
    const incoming = controlSideKey('in', 'C');
    const outgoing = controlSideKey('out', 'C');
    const tap = controlSideKey('tap', 'C');
    const scorer = stubScorer((sides) => {
      const inSide = sides.get(incoming);
      const outSide = sides.get(outgoing);
      if (inSide === 'top' && outSide === 'left') return 0;
      if (inSide === 'left' && outSide === 'right') return 2;
      if (inSide === 'top' && outSide === 'bottom') return 3;
      return 5;
    });
    const optimized = optimizeControlSides(
      line(nodes),
      edges,
      geometry.positions,
      geometry.heights,
      sideMap([
        [incoming, 'top'],
        [outgoing, 'right'],
        [tap, 'bottom'],
      ]),
      { score: scorer, route: () => new Map(), maxPasses: 2 },
    );
    expect(optimized.get(incoming)).toBe('left');
    expect(optimized.get(outgoing)).toBe('right');
  });

  it('rejects a cheaper non-opposite continuation baseline', () => {
    const nodes = {
      IN: control('IN', 100, 300),
      C: control('C', 500, 300),
      OUT: control('OUT', 900, 300),
      T: sink('T', 500, 700),
    };
    const edges = [
      graphEdge('in', 'IN', 'C'),
      graphEdge('out', 'C', 'OUT'),
      graphEdge('tap', 'C', 'T'),
    ];
    const geometry = geometryFor(nodes);
    const incoming = controlSideKey('in', 'C');
    const outgoing = controlSideKey('out', 'C');
    const tap = controlSideKey('tap', 'C');
    const scorer = stubScorer((sides) => {
      const inSide = sides.get(incoming);
      const outSide = sides.get(outgoing);
      if (inSide === 'top' && outSide === 'left') return 0;
      if (inSide === 'left' && outSide === 'right') return 2;
      return 5;
    });
    const optimized = optimizeControlSides(
      line(nodes),
      edges,
      geometry.positions,
      geometry.heights,
      sideMap([
        [incoming, 'top'],
        [outgoing, 'left'],
        [tap, 'bottom'],
      ]),
      { score: scorer, route: () => new Map(), maxPasses: 1 },
    );
    expect(optimized.get(incoming)).toBe('left');
    expect(optimized.get(outgoing)).toBe('right');
  });

  it('does not allow a control-to-control edge to use the same side at both ends', () => {
    const nodes = {
      C: control('C', 500, 300),
      T: control('T', 900, 300),
      Sink: sink('Sink', 900, 500),
    };
    const edges = [graphEdge('c-t', 'C', 'T'), graphEdge('c-sink', 'C', 'Sink')];
    const geometry = geometryFor(nodes);
    const side = controlSideKey('c-t', 'C');
    const other = controlSideKey('c-t', 'T');
    const tap = controlSideKey('c-sink', 'C');
    const scorer = stubScorer((sides) => (sides.get(side) === 'right' ? 0 : 5));
    const optimized = optimizeControlSides(
      line(nodes),
      edges,
      geometry.positions,
      geometry.heights,
      sideMap([
        [side, 'right'],
        [other, 'right'],
        [tap, 'bottom'],
      ]),
      { score: scorer, route: () => new Map(), maxPasses: 1 },
    );
    expect(optimized.get(side)).not.toBe('right');
  });

  it('does not hard-constrain controls with multiple continuations', () => {
    const nodes = {
      IN1: control('IN1', 100, 300),
      IN2: control('IN2', 500, 100),
      C: control('C', 500, 300),
      OUT: control('OUT', 900, 300),
      T: sink('T', 500, 700),
    };
    const edges = [
      graphEdge('in1', 'IN1', 'C'),
      graphEdge('in2', 'IN2', 'C'),
      graphEdge('out', 'C', 'OUT'),
      graphEdge('tap', 'C', 'T'),
    ];
    const geometry = geometryFor(nodes);
    const in1 = controlSideKey('in1', 'C');
    const in2 = controlSideKey('in2', 'C');
    const outgoing = controlSideKey('out', 'C');
    const tap = controlSideKey('tap', 'C');
    const desired = sideMap([
      [in1, 'top'],
      [in2, 'right'],
      [outgoing, 'left'],
      [tap, 'bottom'],
    ]);
    const scorer = stubScorer((sides) =>
      [...desired.entries()].every(([key, side]) => sides.get(key) === side) ? 0 : 5,
    );
    const optimized = optimizeControlSides(
      line(nodes),
      edges,
      geometry.positions,
      geometry.heights,
      sideMap([
        [in1, 'top'],
        [in2, 'left'],
        [outgoing, 'right'],
        [tap, 'bottom'],
      ]),
      { score: scorer, route: () => new Map(), maxPasses: 1 },
    );
    expect(optimized.get(in1)).toBe('top');
    expect(optimized.get(in2)).toBe('right');
    expect(optimized.get(outgoing)).toBe('left');
  });

  for (const connection of ['top-left-top', 'top-left-left'] as const) {
    it(`selects the ${connection} approach when it scores best`, () => {
      const nodes = {
        C: control('C', 0, 0),
        T: sink('T', 400, 200),
      };
      const edges = [graphEdge('edge', 'C', 'T')];
      const geometry = geometryFor(nodes);
      const key = controlSideKey('edge', 'C');
      const optimized = optimizeControlSides(
        line(nodes),
        edges,
        geometry.positions,
        geometry.heights,
        sideMap([[key, 'right']]),
        {
          score: stubScorer((sides) => sides.get(key) === connection ? 0 : 1),
          route: () => new Map(),
          maxPasses: 1,
        },
      );
      expect(optimized.get(key)).toBe(connection);
    });
  }

  it('does not assign two edges to different approaches at the same physical anchor', () => {
    const nodes = {
      C: control('C', 0, 0),
      A: sink('A', 400, 0),
      B: sink('B', 400, 200),
    };
    const edges = [graphEdge('a', 'C', 'A'), graphEdge('b', 'C', 'B')];
    const geometry = geometryFor(nodes);
    const a = controlSideKey('a', 'C');
    const b = controlSideKey('b', 'C');
    const optimized = optimizeControlSides(
      line(nodes),
      edges,
      geometry.positions,
      geometry.heights,
      sideMap([[a, 'right'], [b, 'left']]),
      {
        score: stubScorer((sides) =>
          [...sides.values()].filter((connection) => !connection.includes('-')).length,
        ),
        route: () => new Map(),
      },
    );
    const connections = [optimized.get(a)!, optimized.get(b)!];
    expect(connections.every((connection) => connection.includes('-'))).toBe(true);
    expect(new Set(connections.map(controlConnectionAnchor)).size).toBe(2);
  });

  it('counts crossings between routed paths with diagonal control anchors', () => {
    const nodes = {
      S: control('S', 0, 0),
      T: control('T', 0, 200),
      A: sink('A', 400, 200),
      B: sink('B', 400, 0),
    };
    const edges = [graphEdge('s-a', 'S', 'A'), graphEdge('t-b', 'T', 'B')];
    const geometry = geometryFor(nodes);
    const scorer = createControlSideScorer(
      line(nodes),
      edges,
      geometry.positions,
      geometry.heights,
      geometry.unitOf,
      geometry.unitBounds,
    );
    const score = scorer(new Map<string, ControlConnection>([
      [controlSideKey('s-a', 'S'), 'bottom-right-right'],
      [controlSideKey('t-b', 'T'), 'top-right-right'],
    ]));
    expect(score.crossings).toBeGreaterThan(0);
  });

  it('prefers a corner connection when the bend count ties', () => {
    const nodes = {
      C: control('C', 0, 0),
      T: sink('T', -300, 0),
    };
    const edges = [graphEdge('edge', 'C', 'T')];
    const geometry = geometryFor(nodes);
    const scorer = createControlSideScorer(
      line(nodes),
      edges,
      geometry.positions,
      geometry.heights,
      geometry.unitOf,
      geometry.unitBounds,
    );
    const corner = scorer(
      new Map<string, ControlConnection>([[controlSideKey('edge', 'C'), 'right']]),
    );
    const diagonal = scorer(
      new Map<string, ControlConnection>([[controlSideKey('edge', 'C'), 'top-right-right']]),
    );
    expect(corner.bends).toBe(diagonal.bends);
    expect(diagonal.weightedBends).toBeCloseTo(
      corner.weightedBends + CONTROL_CORNER_BEND_PREFERENCE,
    );
    expect(diagonal.cost).toBeGreaterThan(corner.cost);
  });
});
