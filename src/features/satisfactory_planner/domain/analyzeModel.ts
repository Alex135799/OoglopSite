import { gameData, itemName } from '../api/gameData';
import { buildLines } from './buildLines';
import { buildSupplyLineModel, type AssignedTransportNodes } from './buildSupplyLineModel';
import { detectBottlenecks } from './detectBottlenecks';
import type { LineStats } from './lineStats';
import type {
  Finding,
  NormalizedSave,
  ProductionLine,
  SplitterNode,
  TransportRun,
  SupplyLineModel,
} from './types';

export interface PlannerAnalysis {
  lines: ProductionLine[];
  supplyLines: SupplyLineModel[];
  findings: Finding[];
  lineStats: LineStats;
  power: {
    expectedGeneration: number;
    actualGeneration: number;
    expectedConsumption: number;
    actualConsumption: number;
  };
}

export interface ReconstructedTransport {
  nodes: SplitterNode[];
  runs: TransportRun[];
}

export const reconstructTransport = (
  model: NormalizedSave,
): ReconstructedTransport => {
  const network = model.transport;
  if (network.controls.length === 0 && network.edges.length === 0) {
    return {
      nodes: model.transportNodes ?? [],
      runs: model.transportRuns ?? [],
    };
  }
  const controls = new Map(network.controls.map((control) => [control.id, control]));
  const inputs = new Map<string, Set<string>>();
  const outputs = new Map<string, Set<string>>();
  const directInputs = new Map<string, Set<string>>();
  const directOutputs = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, key: string, value: string) => {
    const set = map.get(key) ?? new Set<string>();
    set.add(value);
    map.set(key, set);
  };
  const runs: TransportRun[] = [];
  for (const edge of network.edges) {
    const source = controls.get(edge.sourceNodeId);
    const target = controls.get(edge.targetNodeId);
    if (source) {
      add(outputs, source.id, edge.targetNodeId);
      if (edge.medium === 'direct') add(directOutputs, source.id, edge.targetNodeId);
    }
    if (target) {
      add(inputs, target.id, edge.sourceNodeId);
      if (edge.medium === 'direct') add(directInputs, target.id, edge.sourceNodeId);
    }
    if (edge.medium !== 'direct') {
      runs.push({
        id: edge.id,
        medium: edge.medium,
        typeId: edge.typeId ?? edge.medium,
        fromNodeId: edge.sourceNodeId,
        toNodeId: edge.targetNodeId,
        ...(edge.itemId ? { itemId: edge.itemId } : {}),
        ...(edge.capacity !== undefined ? { capacity: edge.capacity } : {}),
        ...(edge.unknown ? { unknown: true } : {}),
        segmentCount: edge.segmentCount,
        segmentIds: edge.segmentIds,
      });
    }
  }
  const nodes: SplitterNode[] = network.controls.map((control) => {
    const nodeInputs = [...(inputs.get(control.id) ?? [])].sort();
    const nodeOutputs = [...(outputs.get(control.id) ?? [])].sort();
    const nodeDirectInputs = [...(directInputs.get(control.id) ?? [])].sort();
    const nodeDirectOutputs = [...(directOutputs.get(control.id) ?? [])].sort();
    return {
      ...control,
      inputs: nodeInputs,
      outputs: nodeOutputs,
      ...(nodeDirectInputs.length > 0 ? { directInputs: nodeDirectInputs } : {}),
      ...(nodeDirectOutputs.length > 0 ? { directOutputs: nodeDirectOutputs } : {}),
      ...(nodeDirectInputs.length > 0
        ? {
            inputRoles: nodeDirectInputs.map((id) => ({
              id,
              role: controls.has(id) ? 'continuation' as const : 'sink' as const,
            })),
          }
        : {}),
      ...(nodeDirectOutputs.length > 0
        ? {
            outputRoles: nodeDirectOutputs.map((id) => ({
              id,
              role: controls.has(id) ? 'continuation' as const : 'tap' as const,
            })),
          }
        : {}),
    };
  });
  return { nodes, runs };
};

const mergeTransportLines = (
  lines: ProductionLine[],
  nodes: SplitterNode[],
  runs: TransportRun[],
) => {
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    const value = parent.get(id) ?? id;
    if (value === id) return id;
    const root = find(value);
    parent.set(id, root);
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  const lineForBuilding = new Map<string, string>();
  for (const line of lines) {
    for (const id of line.buildingIds) lineForBuilding.set(id, line.id);
  }
  const controlIds = new Set(nodes.map((node) => node.id));
  const keyFor = (id: string): string => {
    const lineId = lineForBuilding.get(id);
    if (lineId) return lineId;
    return controlIds.has(id) ? `control:${id}` : `endpoint:${id}`;
  };
  const joinIds = (ids: string[]) => {
    const keys = [...new Set(ids.map(keyFor))];
    for (let index = 1; index < keys.length; index += 1) {
      union(keys[0], keys[index]);
    }
  };
  for (const node of nodes) {
    joinIds([node.id, ...node.inputs, ...node.outputs]);
  }
  for (const run of runs) {
    joinIds([run.fromNodeId, run.toNodeId]);
  }
  const groups = new Map<string, ProductionLine[]>();
  for (const line of lines) {
    const root = find(line.id);
    const list = groups.get(root) ?? [];
    list.push(line);
    groups.set(root, list);
  }
  if ([...groups.values()].every((group) => group.length === 1)) return lines;
  return [...groups.values()].map((group) => {
    if (group.length === 1) return group[0];
    const balanceByItem = new Map<string, { itemId: string; supply: number; demand: number }>();
    for (const line of group) {
      for (const entry of line.balance) {
        const existing = balanceByItem.get(entry.itemId) ?? {
          itemId: entry.itemId,
          supply: 0,
          demand: 0,
        };
        existing.supply += entry.supply;
        existing.demand += entry.demand;
        balanceByItem.set(entry.itemId, existing);
      }
    }
    return {
      ...group[0],
      name: group[0].name,
      buildingIds: [...new Set(group.flatMap((line) => line.buildingIds))],
      outputItems: [...new Set(group.flatMap((line) => line.outputItems))],
      flows: group.flatMap((line) => line.flows),
      balance: [...balanceByItem.values()],
    };
  });
};

export const analyzeModel = (
  model: NormalizedSave,
  data = gameData,
): PlannerAnalysis => {
  const transport = reconstructTransport(model);
  const derivedLines = buildLines(model.buildings, {
    itemName: (itemId) => itemName(data, itemId),
  });
  const lines = mergeTransportLines(derivedLines, transport.nodes, transport.runs);
  const lineForBuilding = new Map<string, string>();
  for (const line of lines) {
    for (const buildingId of line.buildingIds) lineForBuilding.set(buildingId, line.id);
  }

  const assignment = new Map<string, AssignedTransportNodes>();
  const ensure = (lineId: string): AssignedTransportNodes => {
    const existing = assignment.get(lineId);
    if (existing) return existing;
    const created = { transportNodes: [], transportRuns: [] };
    assignment.set(lineId, created);
    return created;
  };

  const chooseLine = (ids: string[]): string | undefined => {
    const counts = new Map<string, number>();
    for (const id of ids) {
      const lineId = lineForBuilding.get(id);
      if (!lineId) continue;
      counts.set(lineId, (counts.get(lineId) ?? 0) + 1);
    }
    return [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    )[0]?.[0];
  };

  const adjacency = new Map<string, Set<string>>();
  const transportIds = new Set<string>();
  const link = (a: string, b: string) => {
    const aLinks = adjacency.get(a) ?? new Set<string>();
    aLinks.add(b);
    adjacency.set(a, aLinks);
    const bLinks = adjacency.get(b) ?? new Set<string>();
    bLinks.add(a);
    adjacency.set(b, bLinks);
    transportIds.add(a);
    transportIds.add(b);
  };
  for (const node of transport.nodes) {
    transportIds.add(node.id);
    for (const other of [...node.inputs, ...node.outputs]) link(node.id, other);
  }
  for (const run of transport.runs) link(run.fromNodeId, run.toNodeId);

  const componentLine = new Map<string, string | undefined>();
  const visited = new Set<string>();
  for (const start of transportIds) {
    if (visited.has(start)) continue;
    const members: string[] = [];
    const stack = [start];
    visited.add(start);
    while (stack.length > 0) {
      const id = stack.pop()!;
      members.push(id);
      for (const next of adjacency.get(id) ?? []) {
        if (visited.has(next)) continue;
        visited.add(next);
        stack.push(next);
      }
    }
    const lineId = chooseLine(members);
    for (const member of members) componentLine.set(member, lineId);
  }

  for (const transportNode of transport.nodes) {
    const lineId = componentLine.get(transportNode.id);
    if (!lineId) continue;
    ensure(lineId).transportNodes.push(transportNode);
  }
  for (const run of transport.runs) {
    const lineId =
      componentLine.get(run.fromNodeId) ?? componentLine.get(run.toNodeId);
    if (!lineId) continue;
    ensure(lineId).transportRuns.push(run);
  }

  const supplyLines = lines.map((line) => {
    const built = buildSupplyLineModel(model, line, data, ensure(line.id));
    if (built.buildingIds.length === 0) built.buildingIds = [...line.buildingIds];
    if (built.summary.inputs.length === 0 && built.summary.outputs.length === 0) {
      const balanceByItem = new Map(
        line.balance.map((entry) => [entry.itemId, entry.supply]),
      );
      const items = new Set([
        ...line.balance.filter((entry) => entry.supply > 0).map((entry) => entry.itemId),
        ...line.outputItems,
      ]);
      if (items.size > 0) {
        built.summary.outputs = [...items].map((itemId) => {
          const rate = balanceByItem.get(itemId) ?? 0;
          return {
            itemId,
            expectedRate: rate,
            actualRate: rate,
            unit:
              data.items[itemId]?.form === 'liquid' ||
              data.items[itemId]?.form === 'gas'
                ? 'm³/min'
                : 'items/min',
          };
        });
        built.notes = [...built.notes, 'Rates derived from legacy line data.'];
      }
    }
    return built;
  });
  const power = supplyLines.reduce(
    (total, line) => ({
      expectedGeneration: total.expectedGeneration + line.summary.power.expectedGeneration,
      actualGeneration: total.actualGeneration + line.summary.power.actualGeneration,
      expectedConsumption: total.expectedConsumption + line.summary.power.expectedConsumption,
      actualConsumption: total.actualConsumption + line.summary.power.actualConsumption,
    }),
    {
      expectedGeneration: 0,
      actualGeneration: 0,
      expectedConsumption: 0,
      actualConsumption: 0,
    },
  );
  const findings = detectBottlenecks(model, data, supplyLines);

  const modeledIds = new Set(
    model.buildings.filter((building) => building.modeled).map((building) => building.id),
  );
  const activeLines = supplyLines.filter((line) => line.buildingIds.length > 1);
  const inLines = new Set<string>();
  for (const line of activeLines) {
    for (const id of line.buildingIds) {
      if (modeledIds.has(id)) inLines.add(id);
    }
  }
  const totalCandidates = model.buildings.length;
  const lineStats = {
    activeLines,
    buildingsInLines: inLines.size,
    totalModeled: modeledIds.size,
    totalCandidates,
    flows: activeLines.reduce(
      (total, line) =>
        total +
        Object.values(line.nodes).reduce(
          (count, node) => count + (node.type === 'transport' ? 0 : (node.outputs?.length ?? 0)),
          0,
        ),
      0,
    ),
    ratio: totalCandidates === 0 ? 0 : inLines.size / totalCandidates,
  };

  return {
    lines,
    supplyLines,
    findings,
    lineStats,
    power,
  };
};
