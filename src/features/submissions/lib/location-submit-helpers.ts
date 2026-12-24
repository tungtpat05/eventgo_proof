import { Booth, ChecklistItem } from '@/domain/entities';

export function selectAssignedLocationBooths(
  booths: Booth[],
  supervisorMemberId: string
): Booth[] {
  if (!supervisorMemberId) return [];
  return booths.filter((booth) => booth.supervisorMemberId === supervisorMemberId);
}

export function groupChecklistsByBooth(
  items: ChecklistItem[]
): Record<string, ChecklistItem[]> {
  const grouped: Record<string, ChecklistItem[]> = {};
  for (const item of items) {
    if (!grouped[item.boothId]) {
      grouped[item.boothId] = [];
    }
    grouped[item.boothId].push(item);
  }
  return grouped;
}

export function resolveEffectiveChecklistItemId(
  items: ChecklistItem[],
  selectedItemId: string
): string {
  if (items.length === 0) return '';
  return items.some((item) => item.id === selectedItemId)
    ? selectedItemId
    : items[0].id;
}

export interface BuildSubmitEvidencePayloadInput {
  boothId: string;
  checklistItemId: string;
  notes: string;
  photos: unknown[];
  campaignId: string;
}

export function buildSubmitEvidencePayload(input: BuildSubmitEvidencePayloadInput) {
  return {
    boothId: input.boothId,
    checklistItemId: input.checklistItemId,
    notes: input.notes,
    photosJson: JSON.stringify(input.photos),
    campaignId: input.campaignId,
  };
}
