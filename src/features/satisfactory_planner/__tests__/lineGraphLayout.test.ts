import { describe, expect, it, vi } from 'vitest';
import { gameData } from '../api/gameData';
import { buildSupplyLineModel } from '../domain/buildSupplyLineModel';
import {
  CONTROL_GAP,
  CONTROL_SIZE,
  COLUMN_GAP,
  NODE_HEIGHT,
  NODE_WIDTH,
  SLOT_PITCH,
  assignControlSides,
  controlSideKey,
  type ControlConnection,
  layoutSupplyGraph,
  optimizeControlSides,
  sideAnchor,
  type GraphEdge,
} from '../components/lineGraphLayout';
import type {
  ProductionLine,
  SplitterNode,
  SupplyLineModel,
  SupplySourceNode,
  SupplyTransformerNode,
  TransportRun,
} from '../domain/types';
import { createControlSideScorer } from '../components/controlSideScoring';
import { routeEdges } from '../components/edgeRouting';
import { building, line, model, rates } from './helpers';

const source = (id: string, item: string) =>
  building(id, { outputs: rates({ [item]: 60 }) });

const machine = (id: string, inputs: Record<string, number>, recipeId = `Recipe_${id}`) =>
  building(id, {
    displayName: `Machine ${id}`,
    recipeId,
    inputs: rates(inputs),
    outputs: rates({ Product: 30 }),
  });

const control = (
  id: string,
  inputs: string[],
  outputs: string[],
  itemId: string,
) : SplitterNode => ({
  id,
  typeId: 'Build_ConveyorAttachmentSplitter_C',
  kind: 'splitter',
  itemId,
  inputs,
  outputs,
  directInputs: inputs,
  directOutputs: outputs,
  inputRoles: inputs.map((input) => ({
    id: input,
    role: 'sink' as const,
  })),
  outputRoles: outputs.map((output) => ({
    id: output,
    role: 'tap' as const,
  })),
});

const layout = (
  buildings: ReturnType<typeof building>[],
  transportNodes: SplitterNode[],
  transportRuns: TransportRun[] = [],
  flows: ProductionLine['flows'] = [],
  problemsOnly = false,
) => {
  const rawLine = line('line-1', buildings.map((entry) => entry.id), {
    name: 'Line',
    flows,
  });
  const m = model({ buildings, lines: [rawLine] });
  const supply = buildSupplyLineModel(m, rawLine, gameData, {
    transportNodes,
    transportRuns,
  });
  return layoutSupplyGraph(supply, [], problemsOnly, 150);
};

describe('control side assignment', () => {
  it('keeps one edge per side when a control has four connections', () => {
    const requests = ['a', 'b', 'c', 'd'].map((key) => ({
      key,
      controlId: 'S1',
      controlCenter: { x: 0, y: 0 },
      otherCenter: { x: 200, y: 0 },
    }));
    const sides = assignControlSides(requests);
    expect(new Set(sides.values())).toEqual(new Set(['right', 'left', 'top', 'bottom']));
  });

  it('uses the preferred side when it is available', () => {
    const sides = assignControlSides([
      {
        key: 'a',
        controlId: 'S1',
        controlCenter: { x: 0, y: 0 },
        otherCenter: { x: 0, y: 200 },
      },
    ]);
    expect(sides.get('a')).toBe('bottom');
  });

  it('places both approach variants at each side midpoint', () => {
    const cases = [
      { connections: ['top-left-top', 'top-left-left'], expected: { x: 89, y: 89 } },
      { connections: ['top-right-top', 'top-right-right'], expected: { x: 111, y: 89 } },
      { connections: ['bottom-right-right', 'bottom-right-bottom'], expected: { x: 111, y: 111 } },
      { connections: ['bottom-left-bottom', 'bottom-left-left'], expected: { x: 89, y: 111 } },
    ] as const;
    for (const { connections, expected } of cases) {
      for (const connection of connections) {
        expect(sideAnchor({ x: 100, y: 100 }, connection)).toEqual(expected);
      }
    }
    expect(sideAnchor({ x: 100, y: 100 }, 'left')).toEqual({ x: 78, y: 100 });
  });
});

  it('stacks generators of the same type vertically', () => {
    const buildings = [
      building('GeneratorA', {
        typeId: 'Build_GeneratorBiomass_Automated_C',
        displayName: 'Biomass Burner',
        powerGeneration: 30,
      }),
      building('GeneratorB', {
        typeId: 'Build_GeneratorBiomass_Automated_C',
        displayName: 'Biomass Burner',
        powerGeneration: 30,
      }),
    ];
    const result = layout(buildings, []);
    const a = result.positions.get('GeneratorA')!;
    const b = result.positions.get('GeneratorB')!;
    expect(a.x).toBe(b.x);
    expect(a.y).not.toBe(b.y);
  });

  it('orders same-recipe machines by the control chain, not by id', () => {
    const buildings = [
      source('A', 'Plate'),
      machine('Build_Smelter_C_Z', { Plate: 30 }, 'Recipe_Smelter'),
      machine('Build_Smelter_C_A', { Plate: 30 }, 'Recipe_Smelter'),
    ];
    const result = layout(buildings, [
      {
        ...control('S1', ['A'], ['Build_Smelter_C_Z', 'S2'], 'Plate'),
        directOutputs: ['Build_Smelter_C_Z', 'S2'],
        outputRoles: [
          { id: 'Build_Smelter_C_Z', role: 'tap' },
          { id: 'S2', role: 'continuation' },
        ],
      },
      {
        ...control('S2', ['S1'], ['Build_Smelter_C_A'], 'Plate'),
        directInputs: ['S1'],
        directOutputs: ['Build_Smelter_C_A'],
        inputRoles: [{ id: 'S1', role: 'continuation' }],
        outputRoles: [{ id: 'Build_Smelter_C_A', role: 'tap' }],
      },
    ]);
    expect(result.positions.get('Build_Smelter_C_Z')!.y).toBeLessThan(
      result.positions.get('Build_Smelter_C_A')!.y,
    );
  });

  it('moves control connections to reduce crossings', () => {
    const sourceNode = (id: string, x: number, y: number): SupplySourceNode => ({
      id,
      type: 'source',
      displayName: id,
      position: { x, y, z: 0 },
      clock: 1,
      boost: 0,
      shards: 0,
      expectedPower: 0,
      actualPower: 0,
      outputs: [
        {
          id: `${id}:out`,
          itemId: 'Iron',
          expectedRate: 30,
          actualRate: 30,
        },
      ],
    });
    const sink: SupplyTransformerNode = {
      id: 'D',
      type: 'transformer',
      kind: 'machine',
      displayName: 'D',
      position: { x: 996, y: 598, z: 0 },
      inputs: [
        { id: 'D:in', itemId: 'Iron', expectedRate: 30, actualRate: 30 },
      ],
      outputs: [],
      clock: 1,
      boost: 0,
      shards: 0,
      expectedPower: 0,
      actualPower: 0,
      expectedPowerGeneration: 0,
      actualPowerGeneration: 0,
    };
    const splitLine: SupplyLineModel = {
      id: 'crossing-line',
      name: 'Crossing line',
      roots: [],
      nodes: {
        S1: sourceNode('S1', 792, 58),
        S2: sourceNode('S2', 792, 218),
        S3: sourceNode('S3', 792, 378),
        M: {
          id: 'M',
          type: 'control',
          kind: 'merger',
          displayName: 'Merger',
          itemId: 'Iron',
          inputs: [],
          outputs: [],
          expectedThroughput: 120,
          actualThroughput: 120,
        },
        D: sink,
      },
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
      buildingIds: ['S1', 'S2', 'S3', 'D'],
      transportNodeIds: [],
    };
    const positions = new Map(
      Object.values(splitLine.nodes).map((node) => [node.id, node.position ?? { x: 0, y: 0 }]),
    );
    positions.set('M', { x: 1084, y: 216 });
    const heights = new Map([
      ['S1', 40],
      ['S2', 40],
      ['S3', 40],
      ['D', 40],
      ['M', CONTROL_SIZE],
    ]);
    const edges: GraphEdge[] = [
      { id: 'e1', from: 'S1', to: 'M', itemId: 'Iron', actualRate: 30, unknown: false, atCapacity: false, transportNodeIds: [], transportCount: 0 },
      { id: 'e2', from: 'S2', to: 'M', itemId: 'Iron', actualRate: 30, unknown: false, atCapacity: false, transportNodeIds: [], transportCount: 0 },
      { id: 'e3', from: 'S3', to: 'M', itemId: 'Iron', actualRate: 30, unknown: false, atCapacity: false, transportNodeIds: [], transportCount: 0 },
      { id: 'e4', from: 'M', to: 'D', itemId: 'Iron', actualRate: 90, unknown: false, atCapacity: false, transportNodeIds: [], transportCount: 0 },
    ];
    const controlCenter = { x: 1106, y: 238 };
    const requests = [
      { key: controlSideKey('e1', 'M'), controlId: 'M', controlCenter, otherCenter: { x: 902, y: 78 } },
      { key: controlSideKey('e2', 'M'), controlId: 'M', controlCenter, otherCenter: { x: 902, y: 238 } },
      { key: controlSideKey('e3', 'M'), controlId: 'M', controlCenter, otherCenter: { x: 902, y: 398 } },
      { key: controlSideKey('e4', 'M'), controlId: 'M', controlCenter, otherCenter: { x: 1106, y: 618 } },
    ];
    const unitOf = new Map(
      ['S1', 'S2', 'S3', 'D', 'M'].map((id) => [id, `unit:${id}`]),
    );
    const unitBounds = new Map(
      ['S1', 'S2', 'S3', 'D', 'M'].map((id) => {
        const position = positions.get(id)!;
        const control = id === 'M';
        return [
          `unit:${id}`,
          {
            x: position.x,
            y: position.y,
            width: control ? CONTROL_SIZE : NODE_WIDTH,
            height: control ? CONTROL_SIZE : 40,
          },
        ] as const;
      }),
    );
    const route = vi.fn((sides: Map<string, ControlConnection>) =>
      routeEdges(
        splitLine,
        edges,
        positions,
        heights,
        sides,
        unitOf,
        unitBounds,
      ).routes,
    );
    const optimized = optimizeControlSides(
      splitLine,
      edges,
      positions,
      heights,
      assignControlSides(requests),
      {
        score: createControlSideScorer(
          splitLine,
          edges,
          positions,
          heights,
          unitOf,
          unitBounds,
        ),
        route,
      },
    );
    expect(route.mock.calls.length).toBeGreaterThan(1);
    expect(optimized.get(controlSideKey('e1', 'M'))).toBe('top');
    expect(optimized.get(controlSideKey('e2', 'M'))).toBe('left');
    expect(optimized.get(controlSideKey('e3', 'M'))).toBe('bottom');
    expect(optimized.get(controlSideKey('e4', 'M'))).toBe('bottom-left-bottom');
  });

describe('machine-attached control layout', () => {
  it('keeps every fan-out edge from a source port', () => {
    const buildings = [
      source('A', 'One'),
      machine('B', { One: 30 }),
      machine('C', { One: 30 }),
    ];
    const result = layout(buildings, [], [], [
      { from: 'A', to: 'B', itemId: 'One', rate: 30 },
      { from: 'A', to: 'C', itemId: 'One', rate: 30 },
    ]);
    expect(result.edges.map((edge) => edge.to).sort()).toEqual(['B', 'C']);
  });

  it('does not mark a belt at partial capacity as full', () => {
    const buildings = [
      source('A', 'Desc_OreIron_C'),
      machine('B', { Desc_OreIron_C: 60 }),
    ];
    const run: TransportRun = {
      id: 'run-1',
      medium: 'belt',
      typeId: 'Build_ConveyorBeltMk1_C',
      fromNodeId: 'A',
      toNodeId: 'B',
      itemId: 'Desc_OreIron_C',
      capacity: 90,
      segmentCount: 1,
      segmentIds: ['belt-1'],
    };
    const result = layout(buildings, [], [run]);
    expect(result.edges[0]).toMatchObject({
      beltCapacity: 90,
      beltActualRate: 60,
      atCapacity: false,
    });
  });

  it('keeps a bottleneck splitter in the problems-only view', () => {
    const buildings = [
      source('A', 'Desc_OreIron_C'),
      machine('B', { Desc_OreIron_C: 60 }),
      machine('C', { Desc_OreIron_C: 60 }),
    ];
    const splitter: SplitterNode = {
      ...control('S1', ['A'], ['B', 'C'], 'Desc_OreIron_C'),
      directOutputs: [],
      outputRoles: [],
    };
    const runs: TransportRun[] = [
      {
        id: 'run-B',
        medium: 'belt',
        typeId: 'Build_ConveyorBeltMk1_C',
        fromNodeId: 'S1',
        toNodeId: 'B',
        itemId: 'Desc_OreIron_C',
        capacity: 20,
        segmentCount: 1,
        segmentIds: ['belt-B'],
      },
      {
        id: 'run-C',
        medium: 'belt',
        typeId: 'Build_ConveyorBeltMk1_C',
        fromNodeId: 'S1',
        toNodeId: 'C',
        itemId: 'Desc_OreIron_C',
        capacity: 30,
        segmentCount: 1,
        segmentIds: ['belt-C'],
      },
    ];
    const result = layout(buildings, [splitter], runs, [], true);
    expect(result.problemIds.has('S1')).toBe(true);
    expect(result.visibleIds).toContain('S1');
  });

  it('keeps collapsed belt capacity metadata on the drawn edge', () => {
    const buildings = [
      source('A', 'Desc_OreIron_C'),
      machine('B', { Desc_OreIron_C: 60 }),
    ];
    const run: TransportRun = {
      id: 'run-1',
      medium: 'belt',
      typeId: 'Build_ConveyorBeltMk1_C',
      fromNodeId: 'A',
      toNodeId: 'B',
      itemId: 'Desc_OreIron_C',
      capacity: 30,
      segmentCount: 2,
      segmentIds: ['belt-1', 'belt-2'],
    };
    const result = layout(buildings, [], [run]);
    expect(result.edges).toHaveLength(1);
    expect(result.edges[0]).toMatchObject({
      from: 'A',
      to: 'B',
      transportNodeIds: ['run-1'],
      transportCount: 1,
      beltCapacity: 30,
      beltActualRate: 30,
      atCapacity: true,
    });
  });

  it('places input controls in recipe order in progressively farther columns', () => {
    const buildings = [source('A', 'One'), source('B', 'Two'), machine('C', { One: 30, Two: 30 })];
    const result = layout(buildings, [
      control('S1', ['A'], ['C'], 'One'),
      control('S2', ['B'], ['C'], 'Two'),
    ]);
    const c = result.positions.get('C')!;
    const s1 = result.positions.get('S1')!;
    const s2 = result.positions.get('S2')!;
    expect(s1.x).toBeLessThan(c.x);
    expect(s2.x).toBeLessThan(s1.x);
    expect(s1.x).toBeCloseTo(c.x - CONTROL_GAP - CONTROL_SIZE);
    expect(s2.x).toBeCloseTo(c.x - CONTROL_GAP - CONTROL_SIZE - (CONTROL_SIZE + COLUMN_GAP));
    const h = result.heights.get('C')!;
    expect(s1.y + CONTROL_SIZE / 2).toBeCloseTo(c.y + h / 3);
    expect(s2.y + CONTROL_SIZE / 2).toBeCloseTo(c.y + (h * 2) / 3);
  });

  it('uses vertical slots and expands row height for same-port controls', () => {
    const buildings = [source('A', 'One'), machine('C', { One: 60 })];
    const result = layout(buildings, [
      control('S1', ['A'], ['C'], 'One'),
      control('S2', ['A'], ['C'], 'One'),
    ]);
    const s1 = result.positions.get('S1')!;
    const s2 = result.positions.get('S2')!;
    expect(s1.x).toBeCloseTo(s2.x);
    expect(Math.abs(s1.y - s2.y)).toBeCloseTo(SLOT_PITCH);
    expect(result.heights.get('C')).toBeGreaterThan(NODE_HEIGHT);
    expect(result.attachments.find((entry) => entry.controlId === 'S1')?.slotCount).toBe(2);
  });

  it('anchors a splitter beside the first machine it feeds', () => {
    const buildings = [
      source('A', 'One'),
      machine('C1', { One: 30 }, 'Recipe_Shared'),
      machine('C2', { One: 30 }, 'Recipe_Shared'),
    ];
    const result = layout(buildings, [control('S1', ['A'], ['C1', 'C2'], 'One')]);
    const c1 = result.positions.get('C1')!;
    const c2 = result.positions.get('C2')!;
    const s1 = result.positions.get('S1')!;
    expect(s1.x).toBeLessThan(c1.x);
    const h1 = result.heights.get('C1')!;
    const h2 = result.heights.get('C2')!;
    expect(s1.y).toBeCloseTo(
      (c1.y + h1 / 2 + c2.y + h2 / 2) / 2 - CONTROL_SIZE / 2,
    );
    expect(result.attachments.find((entry) => entry.controlId === 'S1')?.machineId).toBe('C1');
  });

  it('aligns a merger with the selected output point of a multi-output machine', () => {
    const buildings = [
      building('B', {
        displayName: 'Multi output',
        outputs: rates({ One: 30, Two: 30 }),
      }),
      machine('D', { Two: 30 }),
    ];
    const merger = {
      ...control('M1', ['B'], ['D'], 'Two'),
      kind: 'merger' as const,
      typeId: 'Build_ConveyorAttachmentMerger_C',
      inputRoles: [{ id: 'B', role: 'sink' as const }],
      outputRoles: [{ id: 'D', role: 'tap' as const }],
    };
    const result = layout(buildings, [merger]);
    const b = result.positions.get('B')!;
    const m1 = result.positions.get('M1')!;
    const h = result.heights.get('B')!;
    expect(m1.x).toBeGreaterThan(b.x + NODE_WIDTH);
    expect(m1.y + CONTROL_SIZE / 2).toBeCloseTo(b.y + (h * 2) / 3);
  });

  it('places mergers to the right of their source machines', () => {
    const buildings = [
      machine('C1', { One: 30 }, 'Recipe_Shared'),
      machine('C2', { One: 30 }, 'Recipe_Shared'),
      machine('D', { One: 60 }),
    ];
    const merger = {
      ...control('M1', ['C1', 'C2'], ['D'], 'One'),
      kind: 'merger' as const,
      typeId: 'Build_ConveyorAttachmentMerger_C',
      inputRoles: [
        { id: 'C1', role: 'sink' as const },
        { id: 'C2', role: 'sink' as const },
      ],
      outputRoles: [{ id: 'D', role: 'tap' as const }],
    };
    const result = layout(buildings, [merger]);
    const c1 = result.positions.get('C1')!;
    const c2 = result.positions.get('C2')!;
    const m1 = result.positions.get('M1')!;
    expect(m1.x).toBeGreaterThan(c1.x + NODE_WIDTH);
    expect(m1.x).toBeGreaterThan(c2.x + NODE_WIDTH);
    expect(result.attachments.find((entry) => entry.controlId === 'M1')?.side).toBe('right');
  });

  it('groups machines with the same recipe into one column without merging nodes', () => {
    const buildings = [
      source('A', 'One'),
      machine('C1', { One: 30 }, 'Recipe_Shared'),
      machine('C2', { One: 30 }, 'Recipe_Shared'),
    ];
    const result = layout(buildings, []);
    expect(result.stackOf.get('C1')).toBe(result.stackOf.get('C2'));
    const c1 = result.positions.get('C1')!;
    const c2 = result.positions.get('C2')!;
    expect(c1.x).toBeCloseTo(c2.x);
    expect(c1.y).not.toBeCloseTo(c2.y);
    expect(result.visibleIds).toContain('C1');
    expect(result.visibleIds).toContain('C2');
  });
});
