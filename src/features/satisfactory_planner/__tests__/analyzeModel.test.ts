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
});
