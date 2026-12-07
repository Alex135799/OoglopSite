import type {
  Building,
  Coverage,
  Finding,
  ItemRate,
  PowerNameplate,
  PowerSummary,
  ProductionLine,
  RecipeAmount,
  SaveCounts,
  SaveModel,
  SplitterNode,
  TransportRun,
} from '../domain/types';
import { gameData } from '../api/gameData';
import { transportNetworkFromLegacy } from '../domain/transportNetwork';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const asString = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.length > 0 ? value : fallback;

const asArray = <T>(value: unknown): T[] => (Array.isArray(value) ? value as T[] : []);

const emptyCoverage = (buildings: Building[]): Coverage => ({
  totalBuildings: buildings.length,
  modeledBuildings: buildings.filter((building) => building.modeled).length,
  ratio:
    buildings.length === 0
      ? 1
      : buildings.filter((building) => building.modeled).length / buildings.length,
  unmodeledTypes: [],
});

const emptyCounts = (): SaveCounts => ({
  entities: 0,
  buildables: 0,
  productionBuildings: 0,
  belts: 0,
  pipes: 0,
});

const migrateBuilding = (value: unknown): Building => {
  const raw = isRecord(value) ? value : {};
  const typeId = asString(raw.typeId, '');
  const inputs = asArray<ItemRate>(raw.inputs);
  const outputs = asArray<ItemRate>(raw.outputs);
  const clock = asNumber(raw.clock, 1);
  const boost = asNumber(raw.boost, 0);
  const shards = asNumber(raw.shards, 0);
  const rawKind = typeof raw.kind === 'string' ? raw.kind : undefined;
  const knownKind = gameData.generators[typeId]
    ? 'generator'
    : gameData.extractors[typeId]
      ? 'extractor'
      : gameData.machines[typeId]
        ? 'machine'
        : undefined;
  const kind =
    knownKind ??
    (rawKind === 'machine' || rawKind === 'generator' || rawKind === 'extractor' || rawKind === 'unmodeled'
      ? rawKind
      : asNumber(raw.powerGeneration) > 0 || raw.selectedFuel || raw.fuelBuffer
        ? 'generator'
        : raw.modeled
          ? 'machine'
          : 'unmodeled');
  const recipe = {
    ...(typeof raw.recipeId === 'string' ? { recipeId: raw.recipeId } : {}),
    ...(typeof raw.recipeName === 'string' ? { recipeName: raw.recipeName } : {}),
    clock,
    boost,
    shards,
    inputs,
    outputs,
    ...(Array.isArray(raw.recipeInputs)
      ? { recipeInputs: raw.recipeInputs as RecipeAmount[] }
      : {}),
    ...(Array.isArray(raw.recipeOutputs)
      ? { recipeOutputs: raw.recipeOutputs as RecipeAmount[] }
      : {}),
  };
  const migrated = {
    ...raw,
    id: asString(raw.id, ''),
    typeId,
    displayName: asString(raw.displayName, asString(raw.typeId, 'Building')),
    kind,
    physical: {
      ...(isRecord(raw.physical) && isRecord(raw.physical.location)
        ? { location: raw.physical.location as { x: number; y: number; z: number } }
        : isRecord(raw.location)
          ? { location: raw.location as { x: number; y: number; z: number } }
          : {}),
      ...(typeof raw.physicalGroup === 'string'
        ? { physicalGroup: raw.physicalGroup }
        : typeof raw.physical === 'object' && raw.physical !== null && 'physicalGroup' in raw.physical && typeof raw.physical.physicalGroup === 'string'
          ? { physicalGroup: raw.physical.physicalGroup }
          : {}),
      ...(raw.connected || (isRecord(raw.physical) && raw.physical.connected)
        ? { connected: true }
        : {}),
    },
    modeling: {
      modeled: Boolean(raw.modeled),
      ...(raw.knownType ? { knownType: true } : {}),
    },
    power: {
      consumption: asNumber(raw.powerConsumption),
      generation: asNumber(raw.powerGeneration),
    },
    ...(kind === 'unmodeled' ? {} : { recipe }),
    ...(kind === 'generator'
      ? {
          fuel: {
            ...(typeof raw.selectedFuel === 'string'
              ? { selectedFuel: raw.selectedFuel }
              : {}),
            ...(isRecord(raw.fuelBuffer)
              ? {
                  fuelBuffer: {
                    itemId: asString(raw.fuelBuffer.itemId, ''),
                    amount: asNumber(raw.fuelBuffer.amount),
                    runtimeMinutes: asNumber(raw.fuelBuffer.runtimeMinutes),
                  },
                }
              : {}),
            ...(raw.fuelUnknown ? { fuelUnknown: true } : {}),
          },
        }
      : {}),
    clock,
    boost,
    shards,
    inputs,
    outputs,
    powerConsumption: asNumber(raw.powerConsumption),
    powerGeneration: asNumber(raw.powerGeneration),
    modeled: Boolean(raw.modeled),
  } as Building;
  if (kind === 'unmodeled') {
    delete (migrated as { recipe?: unknown }).recipe;
  }
  return migrated;
};

const powerSummary = (value: unknown): PowerSummary => {
  const raw = isRecord(value) ? value : {};
  const generation = asNumber(raw.generation);
  const consumption = asNumber(raw.consumption);
  const headroom = asNumber(raw.headroom, generation - consumption);
  return {
    generation,
    consumption,
    headroom,
    headroomRatio: asNumber(
      raw.headroomRatio,
      generation > 0 ? headroom / generation : consumption === 0 ? 1 : 0,
    ),
    generators: asNumber(raw.generators),
    consumers: asNumber(raw.consumers),
    unmodeledGenerators: asNumber(raw.unmodeledGenerators),
  };
};

export const isCanonicalSave = (value: unknown): value is SaveModel => {
  if (!isRecord(value)) return false;
  const model = value as Partial<SaveModel>;
  return (
    model.schemaVersion === 2 &&
    Array.isArray(model.buildings) &&
    Array.isArray(model.transport?.controls) &&
    Array.isArray(model.transport?.edges) &&
    typeof model.source?.sha256 === 'string' &&
    typeof model.powerNameplate?.generation === 'number' &&
    typeof model.report?.coverage?.ratio === 'number'
  );
};

export const migrateSaveModel = (value: unknown): SaveModel | undefined => {
  if (!isRecord(value)) return undefined;
  if (isCanonicalSave(value)) return value;
  if (value.schemaVersion !== 1) return undefined;
  if (!Array.isArray(value.buildings)) return undefined;
  if (!isRecord(value.source) || typeof value.source.sha256 !== 'string') return undefined;

  const buildings = value.buildings.map(migrateBuilding);
  const transportNodes = asArray<SplitterNode>(value.transportNodes);
  const transportRuns = asArray<TransportRun>(value.transportRuns);
  const power = powerSummary(value.power);
  const rawCoverage = isRecord(value.coverage) ? value.coverage : undefined;
  const coverage: Coverage = rawCoverage
    ? {
        totalBuildings: asNumber(rawCoverage.totalBuildings, buildings.length),
        modeledBuildings: asNumber(
          rawCoverage.modeledBuildings,
          emptyCoverage(buildings).modeledBuildings,
        ),
        ratio: asNumber(rawCoverage.ratio, emptyCoverage(buildings).ratio),
        unmodeledTypes: asArray<{ typeId: string; count: number }>(
          rawCoverage.unmodeledTypes,
        ),
      }
    : emptyCoverage(buildings);
  const rawCounts = isRecord(value.counts) ? value.counts : undefined;
  const counts: SaveCounts = rawCounts
    ? {
        entities: asNumber(rawCounts.entities),
        buildables: asNumber(rawCounts.buildables),
        productionBuildings: asNumber(rawCounts.productionBuildings),
        belts: asNumber(rawCounts.belts),
        pipes: asNumber(rawCounts.pipes),
      }
    : emptyCounts();
  const warnings = asArray<unknown>(value.warnings).filter(
    (warning): warning is string => typeof warning === 'string',
  );
  const powerNameplate: PowerNameplate = {
    generation: power.generation,
    consumption: power.consumption,
    generators: power.generators,
    consumers: power.consumers,
    unmodeledGenerators: power.unmodeledGenerators,
  };

  return {
    ...value,
    schemaVersion: 2,
    gameDataVersion: asString(value.gameDataVersion, '1.2'),
    saveGameVersion: asString(value.saveGameVersion, 'legacy save'),
    importedAt: asString(value.importedAt, new Date().toISOString()),
    source: {
      fileName: asString(value.source.fileName, 'checkpoint.sav'),
      sha256: value.source.sha256,
      size: asNumber(value.source.size),
    },
    buildings,
    transport: transportNetworkFromLegacy(transportNodes, transportRuns),
    powerNameplate,
    report: { coverage, counts, warnings },
    transportNodes,
    transportRuns,
    lines: asArray<ProductionLine>(value.lines),
    power,
    findings: asArray<Finding>(value.findings),
    coverage,
    counts,
    warnings,
  } as SaveModel;
};
