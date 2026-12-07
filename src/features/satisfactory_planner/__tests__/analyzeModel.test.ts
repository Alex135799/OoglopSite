import { describe, expect, it } from 'vitest';
import { analyzeModel } from '../domain/analyzeModel';
import { building, model, rates } from './helpers';

describe('analyzeModel', () => {
  it('merges generator lines connected through a chain of transport controls', () => {
    const biofuel = rates({ Desc_PackagedBiofuel_C: 2.4 });
    const generatorA = building('GeneratorA', {
      typeId: 'Build_GeneratorBiomass_Automated_C',
      displayName: 'Biomass Burner',
      powerGeneration: 30,
      inputs: biofuel,
    });
    const generatorB = building('GeneratorB', {
      typeId: 'Build_GeneratorBiomass_Automated_C',
      displayName: 'Biomass Burner',
      powerGeneration: 30,
      inputs: biofuel,
    });
    const edge = (
      id: string,
      sourceNodeId: string,
      targetNodeId: string,
    ) => ({
      id,
      sourceNodeId,
      targetNodeId,
      medium: 'belt' as const,
      typeId: 'Build_ConveyorBeltMk1_C',
      itemId: 'Desc_PackagedBiofuel_C',
      capacity: 60,
      segmentCount: 2,
      segmentIds: [`${id}:1`, `${id}:2`],
    });
    const sourceModel = model({
      buildings: [generatorA, generatorB],
      transport: {
        controls: [
          {
            id: 'Storage',
            typeId: 'Build_StorageContainerMk1_C',
            kind: 'storage',
            itemId: 'Desc_PackagedBiofuel_C',
            contents: [{ itemId: 'Desc_PackagedBiofuel_C', amount: 42 }],
          },
          {
            id: 'Splitter1',
            typeId: 'Build_ConveyorAttachmentSplitter_C',
            kind: 'splitter',
            itemId: 'Desc_PackagedBiofuel_C',
          },
          {
            id: 'Splitter2',
            typeId: 'Build_ConveyorAttachmentSplitter_C',
            kind: 'splitter',
            itemId: 'Desc_PackagedBiofuel_C',
          },
        ],
        edges: [
          edge('storage-splitter-1', 'Storage', 'Splitter1'),
          edge('splitter-1-generator-a', 'Splitter1', 'GeneratorA'),
          edge('splitter-1-splitter-2', 'Splitter1', 'Splitter2'),
          edge('splitter-2-generator-b', 'Splitter2', 'GeneratorB'),
        ],
      },
    });
    const analysis = analyzeModel(sourceModel);
    expect(analysis.lines).toHaveLength(1);
    expect(analysis.lines[0].buildingIds).toEqual(['GeneratorA', 'GeneratorB']);
    expect(analysis.supplyLines).toHaveLength(1);
    expect(analysis.supplyLines[0].buildingIds).toEqual(['GeneratorA', 'GeneratorB']);
    expect(analysis.supplyLines[0].nodes.Storage).toMatchObject({
      type: 'control',
      kind: 'storage',
      contents: [{ itemId: 'Desc_PackagedBiofuel_C', amount: 42 }],
    });
    expect(analysis.supplyLines[0].nodes.Splitter1).toMatchObject({ kind: 'splitter' });
    expect(analysis.supplyLines[0].nodes.Splitter2).toMatchObject({ kind: 'splitter' });
  });

  it('assigns transport components independent of edge order', () => {
    const item = 'Desc_IronIngot_C';
    const buildingA = building('A', {
      displayName: 'Producer',
      physicalGroup: 'chain',
      outputs: rates({ [item]: 30 }),
    });
    const buildingB = building('B', {
      displayName: 'Consumer',
      physicalGroup: 'chain',
      inputs: rates({ [item]: 30 }),
    });
    const controls = ['S1', 'S2', 'S3', 'S4'].map((id) => ({
      id,
      typeId: 'Build_ConveyorAttachmentSplitter_C',
      kind: 'splitter' as const,
      itemId: item,
    }));
    const edge = (id: string, sourceNodeId: string, targetNodeId: string) => ({
      id,
      sourceNodeId,
      targetNodeId,
      medium: 'belt' as const,
      typeId: 'Build_ConveyorBeltMk1_C',
      itemId: item,
      capacity: 60,
      segmentCount: 2,
      segmentIds: [`${id}:1`, `${id}:2`],
    });
    const baseEdges = [
      edge('a-s1', 'A', 'S1'),
      edge('s1-s2', 'S1', 'S2'),
      edge('s2-s3', 'S2', 'S3'),
      edge('s3-s4', 'S3', 'S4'),
      edge('s4-b', 'S4', 'B'),
    ];
    const permutations = [
      baseEdges,
      [baseEdges[2], baseEdges[0], baseEdges[1], baseEdges[3], baseEdges[4]],
      [baseEdges[3], baseEdges[2], baseEdges[4], baseEdges[1], baseEdges[0]],
    ];
    const normalize = (edges: typeof baseEdges) => {
      const analysis = analyzeModel(
        model({
          buildings: [buildingA, buildingB],
          transport: { controls, edges },
        }),
      );
      expect(analysis.supplyLines).toHaveLength(1);
      const line = analysis.supplyLines[0];
      return {
        controls: Object.values(line.nodes)
          .filter((node) => node.type === 'control')
          .map((node) => node.id)
          .sort(),
        inputs: line.summary.inputs
          .map((entry) => [entry.itemId, entry.expectedRate, entry.actualRate, entry.unit])
          .sort(),
        outputs: line.summary.outputs
          .map((entry) => [entry.itemId, entry.expectedRate, entry.actualRate, entry.unit])
          .sort(),
      };
    };
    const results = permutations.map(normalize);
    expect(results[1]).toEqual(results[0]);
    expect(results[2]).toEqual(results[0]);
    expect(results[0].controls).toEqual(['S1', 'S2', 'S3', 'S4']);
  });
});
