import type {
  ControlNodeSpec,
  SplitterNode,
  TransportEdge,
  TransportNetwork,
  TransportRun,
} from './types';

export const transportNetworkFromLegacy = (
  nodes: SplitterNode[],
  runs: TransportRun[],
): TransportNetwork => {
  const controls: ControlNodeSpec[] = nodes.map((node) => ({
    id: node.id,
    typeId: node.typeId,
    kind: node.kind,
    ...(node.itemId ? { itemId: node.itemId } : {}),
    ...(node.contents ? { contents: node.contents } : {}),
    ...(node.storedAmount !== undefined ? { storedAmount: node.storedAmount } : {}),
  }));
  const edges: TransportEdge[] = runs.map((run) => ({
    id: run.id,
    sourceNodeId: run.fromNodeId,
    targetNodeId: run.toNodeId,
    medium: run.medium,
    ...(run.typeId ? { typeId: run.typeId } : {}),
    ...(run.itemId ? { itemId: run.itemId } : {}),
    ...(run.capacity !== undefined ? { capacity: run.capacity } : {}),
    ...(run.unknown ? { unknown: true } : {}),
    segmentCount: run.segmentCount,
    segmentIds: run.segmentIds,
  }));
  const covered = new Set(
    edges.map((edge) => `${edge.sourceNodeId}\u0000${edge.targetNodeId}`),
  );
  const addDirect = (sourceNodeId: string, targetNodeId: string, itemId?: string) => {
    const key = `${sourceNodeId}\u0000${targetNodeId}`;
    if (covered.has(key)) return;
    covered.add(key);
    edges.push({
      id: `direct:${sourceNodeId}->${targetNodeId}`,
      sourceNodeId,
      targetNodeId,
      medium: 'direct',
      ...(itemId ? { itemId } : {}),
      segmentCount: 0,
      segmentIds: [],
    });
  };
  for (const node of nodes) {
    for (const source of node.directInputs ?? []) {
      addDirect(source, node.id, node.itemId);
    }
    for (const target of node.directOutputs ?? []) {
      addDirect(node.id, target, node.itemId);
    }
  }
  return { controls, edges };
};
