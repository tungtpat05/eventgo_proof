import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('getCurrentUserSession verifies JWT locally via verifyClaimsWithTimeout and skips auth call without cookie', () => {
  const filePath = path.resolve(process.cwd(), 'src/application/use-cases/auth/get-current-user.ts');
  const content = fs.readFileSync(filePath, 'utf8');
  assert.ok(content.includes('hasSupabaseAuthCookie'), 'Must check auth cookie existence first');
  assert.ok(content.includes('verifyClaimsWithTimeout'), 'Must use getClaims helper instead of unconditional getUser');
});

test('assertSystemAdmin reuses session.user.isSystemAdmin without second profiles query and protects getChecklistTemplatesAction', () => {
  const queriesPath = path.resolve(process.cwd(), 'src/features/admin/queries/admin-queries.ts');
  const queriesContent = fs.readFileSync(queriesPath, 'utf8');
  const assertBlockMatch = queriesContent.match(/export async function assertSystemAdmin\(\)[\s\S]*?\r?\n\}/);
  assert.ok(assertBlockMatch, 'assertSystemAdmin must exist in admin-queries.ts');
  assert.ok(
    !assertBlockMatch[0].includes('adminRepo.isSystemAdmin'),
    'assertSystemAdmin must not re-query profiles via adminRepo.isSystemAdmin'
  );
  assert.ok(
    assertBlockMatch[0].includes('session.user.isSystemAdmin'),
    'assertSystemAdmin must check session.user.isSystemAdmin'
  );

  const fetchTplMatch = queriesContent.match(/export async function fetchAdminChecklistTemplatesData\(\)[\s\S]*?\r?\n\}/);
  assert.ok(fetchTplMatch, 'fetchAdminChecklistTemplatesData must exist in admin-queries.ts');
  assert.ok(
    fetchTplMatch[0].includes('assertSystemAdmin()'),
    'fetchAdminChecklistTemplatesData must call assertSystemAdmin()'
  );

  const actionsPath = path.resolve(process.cwd(), 'src/features/admin/actions/admin-actions.ts');
  const actionsContent = fs.readFileSync(actionsPath, 'utf8');
  assert.ok(
    actionsContent.includes('assertSystemAdmin'),
    'admin-actions.ts must import and reuse assertSystemAdmin'
  );
  const tplFnMatch = actionsContent.match(/export async function getChecklistTemplatesAction\(\)[\s\S]*?\r?\n\}/);
  assert.ok(tplFnMatch, 'getChecklistTemplatesAction must exist');
  assert.ok(
    tplFnMatch[0].includes('fetchAdminChecklistTemplatesData()') ||
      tplFnMatch[0].includes('assertSystemAdmin()'),
    'getChecklistTemplatesAction must enforce assertSystemAdmin() directly or via fetchAdminChecklistTemplatesData()'
  );
});

test('createDraftCampaignAction reuses getCurrentUserSession instead of calling getUser and querying profiles separately', () => {
  const filePath = path.resolve(process.cwd(), 'src/features/campaigns/actions/campaign-wizard-actions.ts');
  const content = fs.readFileSync(filePath, 'utf8');
  const fnMatch = content.match(/export async function createDraftCampaignAction\([\s\S]*?\r?\n\}/);
  assert.ok(fnMatch, 'createDraftCampaignAction must exist');
  assert.ok(
    fnMatch[0].includes('getCurrentUserSession()'),
    'createDraftCampaignAction must call getCurrentUserSession()'
  );
  assert.ok(
    !fnMatch[0].includes('supabase.auth.getUser()'),
    'createDraftCampaignAction must not call supabase.auth.getUser()'
  );
  assert.ok(
    !fnMatch[0].includes(".from('profiles')"),
    'createDraftCampaignAction must not query profiles separately'
  );
});
