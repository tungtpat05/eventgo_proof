import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('P0 Audit Database Migration Contract (validate_campaign_activation & transactions RLS)', () => {
  const migrationPath = path.resolve(
    'supabase/migrations/20261224000001_audit_p0_security_and_activation.sql'
  );
  const initialSchemaPath = path.resolve(
    'supabase/migrations/20261002000001_initial_schema.sql'
  );
  const prevRlsMigrationPath = path.resolve(
    'supabase/migrations/20261019000003_fix_subscription_and_transaction_rls.sql'
  );

  test('Migration 20261224000001 exists and redefines validate_campaign_activation with pending invite support', () => {
    assert.ok(fs.existsSync(migrationPath), 'P0 migration file must exist');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    assert.match(
      sql,
      /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.validate_campaign_activation\(\)/i,
      'Must redefine public.validate_campaign_activation()'
    );
    assert.match(sql, /RETURNS\s+TRIGGER/i, 'Must preserve RETURNS TRIGGER');
    assert.match(sql, /LANGUAGE\s+plpgsql/i, 'Must preserve LANGUAGE plpgsql');
    assert.match(sql, /SET\s+search_path\s*=\s*public/i, 'Must preserve SET search_path = public');

    // Checks #1, #2, #3 preserved
    assert.ok(sql.includes('FROM locations WHERE campaign_id = NEW.id'), 'Check #1 must remain intact');
    assert.ok(sql.includes('HAVING COUNT(b.id) = 0'), 'Check #2 must remain intact');
    assert.ok(sql.includes('HAVING COUNT(ci.id) = 0'), 'Check #3 must remain intact');

    // Check #4: Supervisor requires both member_id IS NULL and invite_id IS NULL to fail
    assert.match(
      sql,
      /bsa\.supervisor_member_id\s+IS\s+NULL\s+AND\s+bsa\.supervisor_invite_id\s+IS\s+NULL/i,
      'Check #4 must only fail when both supervisor_member_id and supervisor_invite_id are NULL'
    );

    // Check #5: Approver requires both member_id IS NULL and invite_id IS NULL to fail
    assert.match(
      sql,
      /baa\.approver_member_id\s+IS\s+NULL\s+AND\s+baa\.approver_invite_id\s+IS\s+NULL/i,
      'Check #5 must only fail when both approver_member_id and approver_invite_id are NULL'
    );

    // Trigger trg_validate_campaign_activation remains wired from initial_schema without being dropped
    assert.ok(
      !sql.includes('DROP TRIGGER IF EXISTS trg_validate_campaign_activation'),
      'Must not drop trg_validate_campaign_activation unnecessarily'
    );
    const initialSql = fs.readFileSync(initialSchemaPath, 'utf8');
    assert.ok(
      initialSql.includes('CREATE TRIGGER trg_validate_campaign_activation BEFORE UPDATE OF status ON campaigns'),
      'Initial schema must keep trg_validate_campaign_activation wired'
    );
  });

  test('Migration 20261224000001 drops client INSERT/UPDATE RLS policies on public.transactions while keeping SELECT and System Admin policies intact', () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    const prevRlsSql = fs.readFileSync(prevRlsMigrationPath, 'utf8');

    assert.match(
      sql,
      /DROP\s+POLICY\s+IF\s+EXISTS\s+"Users can update own transactions"\s+ON\s+public\.transactions\s*;/i,
      'Must drop "Users can update own transactions" on public.transactions'
    );
    assert.match(
      sql,
      /DROP\s+POLICY\s+IF\s+EXISTS\s+"Users can insert own transactions"\s+ON\s+public\.transactions\s*;/i,
      'Must drop "Users can insert own transactions" on public.transactions'
    );

    // Ensure read & admin policies are NOT dropped
    assert.ok(
      !/DROP\s+POLICY\s+IF\s+EXISTS\s+"Users can view own transactions"/i.test(sql),
      'Must preserve "Users can view own transactions"'
    );
    assert.ok(
      !/DROP\s+POLICY\s+IF\s+EXISTS\s+"System Admins full access to transactions"/i.test(sql),
      'Must preserve "System Admins full access to transactions"'
    );

    // Confirm both preserved policies exist in prior RLS migration
    assert.ok(
      prevRlsSql.includes('CREATE POLICY "Users can view own transactions"'),
      'Prior RLS migration must define "Users can view own transactions"'
    );
    assert.ok(
      prevRlsSql.includes('CREATE POLICY "System Admins full access to transactions"'),
      'Prior RLS migration must define "System Admins full access to transactions"'
    );
  });

  interface BoothAssignment {
    boothName: string;
    supervisorMemberId: string | null;
    supervisorInviteId: string | null;
    approverMemberId: string | null;
    approverInviteId: string | null;
  }

  function findUnassignedBooths(assignments: BoothAssignment[]) {
    const missingSupervisor = assignments.find(
      (a) => a.supervisorMemberId === null && a.supervisorInviteId === null
    );
    const missingApprover = assignments.find(
      (a) => a.approverMemberId === null && a.approverInviteId === null
    );
    return {
      unassignedSupervisorBooth: missingSupervisor?.boothName ?? null,
      unassignedApproverBooth: missingApprover?.boothName ?? null,
    };
  }

  test('Activation assignment contract allows pending invites and blocks only when both member_id and invite_id are null', () => {
    const withPendingInvites: BoothAssignment[] = [
      {
        boothName: 'Booth A1',
        supervisorMemberId: null,
        supervisorInviteId: 'invite-sup-1',
        approverMemberId: null,
        approverInviteId: 'invite-app-1',
      },
    ];
    assert.deepEqual(findUnassignedBooths(withPendingInvites), {
      unassignedSupervisorBooth: null,
      unassignedApproverBooth: null,
    });

    const missingBothSupervisorIds: BoothAssignment[] = [
      {
        boothName: 'Booth B2',
        supervisorMemberId: null,
        supervisorInviteId: null,
        approverMemberId: 'member-app-1',
        approverInviteId: null,
      },
    ];
    assert.deepEqual(findUnassignedBooths(missingBothSupervisorIds), {
      unassignedSupervisorBooth: 'Booth B2',
      unassignedApproverBooth: null,
    });
  });
});
