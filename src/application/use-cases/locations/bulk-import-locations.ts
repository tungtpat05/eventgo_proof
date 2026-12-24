import { Location } from '@/domain/entities';
import { ValidationError } from '@/domain/errors';
import { LocationRepository, LocationWriteInput } from '@/domain/repositories/location-repository';
import { BoothRepository, BoothWriteInput } from '@/domain/repositories/booth-repository';
import { SupabaseLocationRepository } from '@/infrastructure/repositories/supabase-location-repository';
import { SupabaseBoothRepository } from '@/infrastructure/repositories/supabase-booth-repository';
import {
  MAX_IMPORT_ROWS,
  parseDeadlineCell,
  ParsedLocationRow,
} from '@/infrastructure/excel/excel-import-service';
import { requireCampaignManager } from '@/application/authorization/campaign-access';

export interface BulkImportLocationsDeps {
  locationRepo?: Pick<LocationRepository, 'findByCampaign' | 'bulkSave'>;
  boothRepo?: Pick<BoothRepository, 'bulkSave'>;
  requireManager?: (campaignId: string) => Promise<unknown>;
}

export interface BulkImportLocationsResult {
  count: number;
  createdLocations: number;
  reusedLocations: number;
  createdBooths: number;
  skippedBooths: number;
  locations: Location[];
}

function normalizePart(value: string): string {
  return value.trim().toLowerCase();
}

function makeLocationKey(name: string, address: string, city: string): string {
  return JSON.stringify([normalizePart(name), normalizePart(address), normalizePart(city)]);
}

function makeBoothKey(boothName: string): string {
  return normalizePart(boothName);
}

function toDeadlineDate(rawDeadline: unknown, rowIndex: number): Date | null {
  if (rawDeadline === null || rawDeadline === undefined) {
    return null;
  }
  if (typeof rawDeadline !== 'string') {
    throw new ValidationError(`Row ${rowIndex + 1}: Invalid deadline type.`);
  }
  if (rawDeadline.trim() === '') {
    return null;
  }
  const parsed = parseDeadlineCell(rawDeadline);
  if (parsed.error || !parsed.value) {
    throw new ValidationError(`Row ${rowIndex + 1}: ${parsed.error ?? 'Invalid deadline.'}`);
  }
  return new Date(`${parsed.value}T00:00:00.000Z`);
}

export async function bulkImportLocationsUseCase(
  campaignId: string,
  rows: ParsedLocationRow[],
  deps?: BulkImportLocationsDeps
): Promise<BulkImportLocationsResult> {
  if (!campaignId) {
    throw new ValidationError('Campaign ID is required.');
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new ValidationError('No valid rows to import.');
  }

  if (rows.length > MAX_IMPORT_ROWS) {
    throw new ValidationError(`Import exceeds maximum limit of ${MAX_IMPORT_ROWS} rows.`);
  }

  const requireManager = deps?.requireManager ?? requireCampaignManager;
  await requireManager(campaignId);

  const locationRepo = deps?.locationRepo ?? new SupabaseLocationRepository();
  const boothRepo = deps?.boothRepo ?? new SupabaseBoothRepository();

  const existingLocations = await locationRepo.findByCampaign(campaignId);
  const existingByKey = new Map<string, Location>();
  const boothKeysByLocKey = new Map<string, Set<string>>();

  for (const loc of existingLocations) {
    const locKey = makeLocationKey(loc.name, loc.address, loc.city);
    if (!existingByKey.has(locKey)) {
      existingByKey.set(locKey, loc);
    }
    const boothSet = boothKeysByLocKey.get(locKey) ?? new Set<string>();
    for (const booth of loc.booths ?? []) {
      boothSet.add(makeBoothKey(booth.name));
    }
    boothKeysByLocKey.set(locKey, boothSet);
  }

  const pendingLocationsByKey = new Map<string, LocationWriteInput>();
  const queuedBooths: Array<{ locationKey: string; name: string; deadline: Date | null }> = [];
  const touchedLocationsMap = new Map<string, Location>();

  let reusedLocations = 0;
  let skippedBooths = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row || typeof row !== 'object') {
      throw new ValidationError(`Row ${i + 1}: Invalid row payload.`);
    }
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    const address = typeof row.address === 'string' ? row.address.trim() : '';
    const city = typeof row.city === 'string' ? row.city.trim() : '';

    if (!name || !address || !city) {
      throw new ValidationError(`Row ${i + 1}: Missing required location fields.`);
    }

    const boothName = typeof row.boothName === 'string' ? row.boothName.trim() : '';
    const deadlineDate = toDeadlineDate(row.deadline, i);
    const locKey = makeLocationKey(name, address, city);

    const existingLoc = existingByKey.get(locKey);
    const pendingLoc = pendingLocationsByKey.get(locKey);

    if (existingLoc) {
      reusedLocations += 1;
      touchedLocationsMap.set(locKey, existingLoc);
    } else if (pendingLoc) {
      reusedLocations += 1;
      if (!boothName && deadlineDate && !pendingLoc.deadline) {
        pendingLoc.deadline = deadlineDate;
      }
    } else {
      pendingLocationsByKey.set(locKey, {
        campaignId,
        name,
        address,
        city,
        deadline: boothName ? null : deadlineDate,
      });
    }

    if (boothName) {
      const boothSet = boothKeysByLocKey.get(locKey) ?? new Set<string>();
      const bKey = makeBoothKey(boothName);
      if (boothSet.has(bKey)) {
        skippedBooths += 1;
      } else {
        boothSet.add(bKey);
        boothKeysByLocKey.set(locKey, boothSet);
        queuedBooths.push({
          locationKey: locKey,
          name: boothName,
          deadline: deadlineDate,
        });
      }
    }
  }

  const newLocationInputs = Array.from(pendingLocationsByKey.values());
  const createdLocationList = newLocationInputs.length > 0
    ? await locationRepo.bulkSave(newLocationInputs)
    : [];

  const resolvedLocationByKey = new Map<string, Location>(existingByKey);
  for (const loc of createdLocationList) {
    const locKey = makeLocationKey(loc.name, loc.address, loc.city);
    resolvedLocationByKey.set(locKey, loc);
    touchedLocationsMap.set(locKey, loc);
  }

  const newBoothInputs: BoothWriteInput[] = queuedBooths.map((queued) => {
    const targetLocation = resolvedLocationByKey.get(queued.locationKey);
    if (!targetLocation) {
      throw new ValidationError('Failed to resolve target location for booth creation.');
    }
    return {
      locationId: targetLocation.id,
      name: queued.name,
      code: null,
      description: null,
      deadline: queued.deadline,
    };
  });

  const createdBoothList = newBoothInputs.length > 0
    ? await boothRepo.bulkSave(newBoothInputs)
    : [];
  const createdBooths = createdBoothList.length;

  const createdLocations = createdLocationList.length;

  return {
    count: createdLocations + createdBooths,
    createdLocations,
    reusedLocations,
    createdBooths,
    skippedBooths,
    locations: Array.from(touchedLocationsMap.values()),
  };
}
