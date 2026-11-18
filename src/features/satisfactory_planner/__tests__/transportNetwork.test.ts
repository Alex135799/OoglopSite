import { describe, expect, it } from 'vitest';
import { transportNetworkFromLegacy } from '../domain/transportNetwork';
import type { SplitterNode, TransportRun } from '../domain/types';

const node = (
  id: string,
  directInputs: string[] = [],
  directOutputs: string[] = [],
): SplitterNode => ({
  id,
  typeId: 'Build_ConveyorAttachmentSplitter_C',
  kind: 'splitter',
  itemId: 'Iron',
  inputs: [],
  outputs: [],
  directInputs,
  directOutputs,
});

const run = (fromNodeId: string, toNodeId: string): TransportRun => ({
  id: `${fromNodeId}->${toNodeId}`,
  medium: 'belt',
  typeId: 'Build_ConveyorBeltMk1_C',
  fromNodeId,
  toNodeId,
  segmentCount: 2,
  segmentIds: [`${fromNodeId}->${toNodeId}:1`],
});

describe('transport network conversion', () => {
  it('emits reverse direct edges for control direct inputs', () => {
    const network = transportNetworkFromLegacy(
      [node('S', ['Machine'], ['Sink'])],
      [],
    );
    expect(network.edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceNodeId: 'Machine',
          targetNodeId: 'S',
          medium: 'direct',
        }),
        expect.objectContaining({
          sourceNodeId: 'S',
          targetNodeId: 'Sink',
          medium: 'direct',
        }),
      ]),
    );
  });

  it('deduplicates direct inputs already represented by runs or reciprocal outputs', () => {
    const network = transportNetworkFromLegacy(
      [node('Upstream', [], ['S']), node('S', ['Upstream', 'Machine'], [])],
      [run('Upstream', 'S')],
    );
    expect(
      network.edges.filter(
        (edge) => edge.sourceNodeId === 'Upstream' && edge.targetNodeId === 'S',
      ),
    ).toHaveLength(1);
    expect(
      network.edges.filter(
        (edge) => edge.sourceNodeId === 'Machine' && edge.targetNodeId === 'S',
      ),
    ).toHaveLength(1);
  });
});
