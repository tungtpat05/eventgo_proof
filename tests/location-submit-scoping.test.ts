import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Booth, ChecklistItem } from '../src/domain/entities';
import { ChecklistCategory } from '../src/domain/enums';
import {
  buildSubmitEvidencePayload,
  groupChecklistsByBooth,
  resolveEffectiveChecklistItemId,
  selectAssignedLocationBooths,
} from '../src/features/submissions/lib/location-submit-helpers';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function makeBooth(overrides: Partial<Booth> & { id: string }): Booth {
  const now = new Date('2026-12-24T00:00:00.000Z');
  return {
    locationId: 'loc-1',
    name: `Booth ${overrides.id}`,
    code: null,
    description: null,
    deadline: null,
    supervisorMemberId: null,
    supervisorName: null,
    isSupervisorPending: false,
    approverMemberId: null,
    approverName: null,
    isApproverPending: false,
    checklistCount: 0,
    completedChecklistCount: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeChecklistItem(overrides: Partial<ChecklistItem> & { id: string; boothId: string }): ChecklistItem {
  const now = new Date('2026-12-24T00:00:00.000Z');
  return {
    title: `Item ${overrides.id}`,
    description: null,
    category: ChecklistCategory.POSM,
    isRequired: true,
    orderIndex: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test('selectAssignedLocationBooths filters booths strictly by supervisorMemberId', () => {
  const booths: Booth[] = [
    makeBooth({ id: 'booth-1', supervisorMemberId: 'member-sup-1' }),
    makeBooth({ id: 'booth-2', supervisorMemberId: 'member-sup-2' }),
    makeBooth({ id: 'booth-3', supervisorMemberId: null }),
    makeBooth({ id: 'booth-4', supervisorMemberId: 'member-sup-1' }),
  ];

  const assigned = selectAssignedLocationBooths(booths, 'member-sup-1');
  assert.deepEqual(
    assigned.map((b) => b.id),
    ['booth-1', 'booth-4']
  );

  assert.deepEqual(selectAssignedLocationBooths(booths, 'member-unassigned'), []);
});

test('groupChecklistsByBooth groups checklist items under their boothId', () => {
  const items: ChecklistItem[] = [
    makeChecklistItem({ id: 'item-1', boothId: 'booth-1', orderIndex: 0 }),
    makeChecklistItem({ id: 'item-2', boothId: 'booth-2', orderIndex: 0 }),
    makeChecklistItem({ id: 'item-3', boothId: 'booth-1', orderIndex: 1 }),
  ];

  const grouped = groupChecklistsByBooth(items);
  assert.deepEqual(Object.keys(grouped).sort(), ['booth-1', 'booth-2']);
  assert.deepEqual(
    grouped['booth-1'].map((i) => i.id),
    ['item-1', 'item-3']
  );
  assert.deepEqual(
    grouped['booth-2'].map((i) => i.id),
    ['item-2']
  );
  assert.deepEqual(groupChecklistsByBooth([]), {});
});

test('resolveEffectiveChecklistItemId keeps valid selection and falls back to first booth item', () => {
  const items: ChecklistItem[] = [
    makeChecklistItem({ id: 'item-a', boothId: 'booth-1', orderIndex: 0 }),
    makeChecklistItem({ id: 'item-b', boothId: 'booth-1', orderIndex: 1 }),
  ];

  assert.equal(resolveEffectiveChecklistItemId(items, 'item-b'), 'item-b');
  assert.equal(resolveEffectiveChecklistItemId(items, 'item-other-booth'), 'item-a');
  assert.equal(resolveEffectiveChecklistItemId([], 'item-b'), '');
});

test('buildSubmitEvidencePayload uses selectedBoothId and includes location.campaignId', () => {
  const payload = buildSubmitEvidencePayload({
    boothId: 'booth-99',
    checklistItemId: 'item-7',
    notes: 'Booth checked',
    photos: [{ id: 'p-1', dataUrl: 'data:image/jpeg;base64,abc', latitude: 10.7, longitude: 106.6 }],
    campaignId: 'camp-42',
  });

  assert.equal(payload.boothId, 'booth-99');
  assert.notEqual(payload.boothId, 'loc-1');
  assert.equal(payload.checklistItemId, 'item-7');
  assert.equal(payload.notes, 'Booth checked');
  assert.equal(payload.campaignId, 'camp-42');
  assert.equal(JSON.parse(payload.photosJson).length, 1);
});

test('LocationSubmitPage scopes booths to current active supervisor and loads checklists via findByBooths', () => {
  const page = readProjectFile('src/app/(dashboard)/locations/[id]/submit/page.tsx');

  assert.ok(
    page.includes('getCurrentUserSession') && page.includes("redirect('/login')"),
    'LocationSubmitPage must require authenticated session'
  );
  assert.ok(
    page.includes("from('campaign_members')") && page.includes('selectAssignedLocationBooths'),
    'LocationSubmitPage must look up supervisor campaign_member and filter assigned booths'
  );
  assert.ok(
    page.includes('SupabaseChecklistRepository') && page.includes('.findByBooths('),
    'LocationSubmitPage must batch-load checklists via SupabaseChecklistRepository.findByBooths'
  );
  assert.ok(
    !page.includes('getChecklistItemsUseCase'),
    'LocationSubmitPage must not load campaign-wide checklist items via getChecklistItemsUseCase'
  );
  assert.ok(
    page.includes('assignedBooths={assignedBooths}') && page.includes('checklistsByBooth={checklistsByBooth}'),
    'LocationSubmitPage must pass assignedBooths and checklistsByBooth to SupervisorSubmitForm'
  );
});

test('SupervisorSubmitForm passes selectedBoothId and campaignId to submitEvidenceAction and handles empty booths', () => {
  const form = readProjectFile('src/features/submissions/components/supervisor-submit-form.tsx');

  assert.ok(
    form.includes('assignedBooths') && form.includes('checklistsByBooth'),
    'SupervisorSubmitForm must accept assignedBooths and checklistsByBooth props'
  );
  assert.ok(
    form.includes('/campaigns/supervision/${location.campaignId}'),
    'SupervisorSubmitForm must link unassigned supervisors back to /campaigns/supervision/${location.campaignId}'
  );
  assert.ok(
    !form.includes('submitEvidenceAction(\n      location.id,') &&
      !form.includes('submitEvidenceAction(location.id'),
    'SupervisorSubmitForm must never pass location.id as boothId to submitEvidenceAction'
  );
  assert.ok(
    form.includes('buildSubmitEvidencePayload') && form.includes('location.campaignId'),
    'SupervisorSubmitForm must build payload with selected boothId and location.campaignId'
  );
  assert.ok(
    form.includes('boothName={selectedBooth?.name}') && form.includes('locationName={location.name}'),
    'SupervisorSubmitForm must pass selectedBooth?.name and location.name to CameraUploader'
  );
});
