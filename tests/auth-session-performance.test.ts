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
  const filePath = path.resolve(process.cwd(), 'src/features/admin/actions/admin-actions.ts');
  const content = fs.readFileSync(filePath, 'utf8');
  const assertBlockMatch = content.match(/async function assertSystemAdmin\(\)[\s\S]*?\r?\n\}/);
  assert.ok(assertBlockMatch, 'assertSystemAdmin must exist');
  assert.ok(
    !assertBlockMatch[0].includes('adminRepo.isSystemAdmin'),
    'assertSystemAdmin must not re-query profiles via adminRepo.isSystemAdmin'
  );
  assert.ok(
    assertBlockMatch[0].includes('session.user.isSystemAdmin'),
    'assertSystemAdmin must check session.user.isSystemAdmin'
  );

  const tplFnMatch = content.match(/export async function getChecklistTemplatesAction\(\)[\s\S]*?\r?\n\}/);
  assert.ok(tplFnMatch, 'getChecklistTemplatesAction must exist');
  assert.ok(
    tplFnMatch[0].includes('assertSystemAdmin()'),
    'getChecklistTemplatesAction must call assertSystemAdmin()'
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
