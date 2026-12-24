import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CampaignRole, CampaignMemberStatus } from '../src/domain/enums';
import { getRoleLabel, getMemberStatusLabel } from '../src/lib/i18n/enum-presenters';

test('i18n roles.json dictionaries have key parity between Vietnamese and English', () => {
  const viPath = path.resolve(process.cwd(), 'messages/vi/roles.json');
  const enPath = path.resolve(process.cwd(), 'messages/en/roles.json');

  assert.ok(fs.existsSync(viPath), 'messages/vi/roles.json must exist');
  assert.ok(fs.existsSync(enPath), 'messages/en/roles.json must exist');

  const vi = JSON.parse(fs.readFileSync(viPath, 'utf8'));
  const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));

  const viKeys = Object.keys(vi).sort();
  const enKeys = Object.keys(en).sort();
  assert.deepEqual(viKeys, enKeys, 'Root keys in roles.json must be identical across languages');

  assert.deepEqual(
    Object.keys(vi.roles).sort(),
    Object.keys(en.roles).sort(),
    'Roles namespace keys must match'
  );
  assert.deepEqual(
    Object.keys(vi.memberStatus).sort(),
    Object.keys(en.memberStatus).sort(),
    'MemberStatus namespace keys must match'
  );
});

test('getRoleLabel resolves natural localized text and never leaks raw keys', () => {
  const vi = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/roles.json'), 'utf8')
  );
  const en = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/en/roles.json'), 'utf8')
  );

  type NestedDict = { [key: string]: string | NestedDict };

  const mockTranslate = (dict: NestedDict) => (key: string) => {
    const parts = key.split('.');
    let cur: string | NestedDict = dict;
    for (const part of parts) {
      if (cur && typeof cur === 'object' && part in cur) {
        cur = cur[part];
      } else {
        return key; // Default next-intl behavior on missing key
      }
    }
    return typeof cur === 'string' ? cur : key;
  };

  const tVi = mockTranslate(vi);
  const tEn = mockTranslate(en);

  // Vietnamese evaluation
  const viManager = getRoleLabel(CampaignRole.MANAGER, tVi);
  assert.equal(viManager, 'Quản lý chiến dịch');
  assert.notEqual(viManager, 'roles.MANAGER');

  const viSupervisor = getRoleLabel(CampaignRole.SUPERVISOR, tVi);
  assert.equal(viSupervisor, 'Giám sát hiện trường');
  assert.notEqual(viSupervisor, 'roles.SUPERVISOR');

  const viApprover = getRoleLabel(CampaignRole.APPROVER, tVi);
  assert.equal(viApprover, 'Người kiểm duyệt');
  assert.notEqual(viApprover, 'roles.APPROVER');

  // English evaluation
  const enManager = getRoleLabel(CampaignRole.MANAGER, tEn);
  assert.equal(enManager, 'Campaign Manager');
  assert.notEqual(enManager, 'roles.MANAGER');

  const enSupervisor = getRoleLabel(CampaignRole.SUPERVISOR, tEn);
  assert.equal(enSupervisor, 'Site Supervisor');
  assert.notEqual(enSupervisor, 'roles.SUPERVISOR');

  const enApprover = getRoleLabel(CampaignRole.APPROVER, tEn);
  assert.equal(enApprover, 'Evidence Approver');
  assert.notEqual(enApprover, 'roles.APPROVER');
});

test('getMemberStatusLabel resolves natural localized status and never leaks raw keys', () => {
  const vi = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/roles.json'), 'utf8')
  );
  const en = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/en/roles.json'), 'utf8')
  );

  type NestedDict = { [key: string]: string | NestedDict };

  const mockTranslate = (dict: NestedDict) => (key: string) => {
    const parts = key.split('.');
    let cur: string | NestedDict = dict;
    for (const part of parts) {
      if (cur && typeof cur === 'object' && part in cur) {
        cur = cur[part];
      } else {
        return key;
      }
    }
    return typeof cur === 'string' ? cur : key;
  };

  const tVi = mockTranslate(vi);
  const tEn = mockTranslate(en);

  assert.equal(getMemberStatusLabel(CampaignMemberStatus.ACTIVE, tVi), 'Đang hoạt động');
  assert.equal(getMemberStatusLabel(CampaignMemberStatus.REVOKED, tVi), 'Đã thu hồi');

  assert.equal(getMemberStatusLabel(CampaignMemberStatus.ACTIVE, tEn), 'Active');
  assert.equal(getMemberStatusLabel(CampaignMemberStatus.REVOKED, tEn), 'Revoked');
});

test('migration 20261106000002 safely decouples submission approver requirements', () => {
  const migPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261106000002_decouple_submission_approvers.sql'
  );
  assert.ok(fs.existsSync(migPath), 'Migration file must exist');

  const sql = fs.readFileSync(migPath, 'utf8');

  // 1. Column must allow NULL
  assert.ok(
    sql.includes('ALTER TABLE public.submissions ALTER COLUMN assigned_approver_member_id DROP NOT NULL;'),
    'Must drop NOT NULL on assigned_approver_member_id'
  );

  // 2. Trigger must only validate when NOT NULL
  assert.ok(
    sql.includes('IF NEW.assigned_approver_member_id IS NOT NULL THEN'),
    'Trigger must check only when approver ID is provided'
  );

  // 3. Auto-link pending submissions when approver signs in
  assert.ok(
    sql.includes('UPDATE submissions s') && sql.includes('SET assigned_approver_member_id = new_member_id'),
    'Must auto-link unassigned submissions when approver claims invite'
  );

  // 4. Fallback manager check in is_submission_approver
  assert.ok(
    sql.includes('public.is_campaign_manager(l.campaign_id)'),
    'Must allow campaign manager fallback review'
  );
});

test('camera operations dictionary contains required GPS warning and retry keys', () => {
  const vi = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/operations.json'), 'utf8')
  );
  const en = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/en/operations.json'), 'utf8')
  );

  const requiredCameraKeys = [
    'gpsRequiredTitle',
    'gpsRequiredDesc',
    'retryGps',
    'gpsAcquiring',
    'gpsDenied',
    'gpsUnavailable',
    'gpsTimeout',
    'gpsMissingPhotosError',
  ];

  for (const key of requiredCameraKeys) {
    assert.ok(vi.camera[key], `Vietnamese camera must define ${key}`);
    assert.ok(en.camera[key], `English camera must define ${key}`);
  }
});

