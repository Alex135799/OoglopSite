import type {
  Building,
  ItemRate,
  NormalizedSave,
  ProductionLine,
} from '../domain/types';

export const building = (
  id: string,
  overrides: Partial<Building> = {},
): Building => {
  const merged = {
    id,
    typeId: 'Build_ConstructorMk1_C',
    displayName: 'Constructor',
    clock: 1,
    boost: 0,
    shards: 0,
    inputs: [],
    outputs: [],
    powerConsumption: 0,
    powerGeneration: 0,
    modeled: true,
    physicalGroup: 'test-group',
    ...overrides,
  } as Building & { kind?: Building['kind'] };
  const kind =
    (overrides as { kind?: Building['kind'] }).kind ??
    ((merged.powerGeneration ?? 0) > 0 ? 'generator' : 'machine');
  return {
    ...merged,
    kind,
    physical: {
      ...(merged.physicalGroup ? { physicalGroup: merged.physicalGroup } : {}),
      ...(merged.location ? { location: merged.location } : {}),
      ...(merged.connected ? { connected: true } : {}),
    },
    modeling: {
      modeled: merged.modeled,
      ...(merged.knownType ? { knownType: true } : {}),
    },
    power: {
      consumption: merged.powerConsumption,
      generation: merged.powerGeneration,
    },
    recipe: {
      ...(merged.recipeId ? { recipeId: merged.recipeId } : {}),
      ...(merged.recipeName ? { recipeName: merged.recipeName } : {}),
      clock: merged.clock,
      boost: merged.boost,
      shards: merged.shards,
      inputs: merged.inputs,
      outputs: merged.outputs,
      ...(merged.recipeInputs ? { recipeInputs: merged.recipeInputs } : {}),
      ...(merged.recipeOutputs ? { recipeOutputs: merged.recipeOutputs } : {}),
    },
    ...(kind === 'generator'
      ? {
          fuel: {
            ...(merged.selectedFuel ? { selectedFuel: merged.selectedFuel } : {}),
            ...(merged.fuelBuffer ? { fuelBuffer: merged.fuelBuffer } : {}),
            ...(merged.fuelUnknown ? { fuelUnknown: true } : {}),
          },
        }
      : {}),
  } as Building;
};

export const rates = (entries: Record<string, number>): ItemRate[] =>
  Object.entries(entries).map(([itemId, rate]) => ({ itemId, rate }));

const emptyCoverage = {
  totalBuildings: 0,
  modeledBuildings: 0,
  ratio: 1,
  unmodeledTypes: [] as { typeId: string; count: number }[],
};
const emptyCounts = {
  entities: 0,
  buildables: 0,
  productionBuildings: 0,
  belts: 0,
  pipes: 0,
};

export const model = (
  overrides: Partial<NormalizedSave> = {},
): NormalizedSave => {
  const coverage = overrides.coverage ?? emptyCoverage;
  const counts = overrides.counts ?? emptyCounts;
  const warnings = overrides.warnings ?? [];
  const generation = overrides.power?.generation ?? 0;
  const consumption = overrides.power?.consumption ?? 0;
  return {
    schemaVersion: 2,
    gameDataVersion: '1.2',
    saveGameVersion: 'save 58 (build 1)',
    importedAt: '2026-01-01T00:00:00.000Z',
    source: {
      fileName: 'test.sav',
      sha256: 'a'.repeat(64),
      size: 1234,
    },
    buildings: [],
    transportNodes: [],
    transportRuns: [],
    lines: [],
    power: {
      generation: 0,
      consumption: 0,
      headroom: 0,
      headroomRatio: 1,
      generators: 0,
      consumers: 0,
      unmodeledGenerators: 0,
    },
    findings: [],
    coverage,
    counts,
    warnings,
    ...overrides,
    transport: overrides.transport ?? { controls: [], edges: [] },
    powerNameplate: overrides.powerNameplate ?? {
      generation,
      consumption,
      generators: overrides.power?.generators ?? 0,
      consumers: overrides.power?.consumers ?? 0,
      unmodeledGenerators: overrides.power?.unmodeledGenerators ?? 0,
    },
    report: overrides.report ?? { coverage, counts, warnings },
  };
};

export const line = (
  id: string,
  buildingIds: string[],
  overrides: Partial<ProductionLine> = {},
): ProductionLine => ({
  id,
  name: `${id} line`,
  outputItems: [],
  buildingIds,
  flows: [],
  balance: [],
  ...overrides,
});
