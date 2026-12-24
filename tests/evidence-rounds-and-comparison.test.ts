import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Evidence } from '../src/domain/entities/evidence';
import { Submission } from '../src/domain/entities/submission';
import { SubmissionStatus } from '../src/domain/enums';

test('migration 20261107000001 defines current_round and round_number with non-destructive versioning', () => {
  const migPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261107000001_evidence_rounds_and_history_tracking.sql'
  );
  assert.ok(fs.existsSync(migPath), 'Migration file must exist');

  const sql = fs.readFileSync(migPath, 'utf8');

  assert.ok(
    sql.includes('current_round INT NOT NULL DEFAULT 1'),
    'Submissions table must add current_round column'
  );
  assert.ok(
    sql.includes('round_number INT NOT NULL DEFAULT 1'),
    'Evidence table must add round_number column'
  );
  assert.ok(
    sql.includes('target_round := existing_round + 1;'),
    'submit_evidence RPC must increment target_round on NEEDS_REVISION'
  );
  assert.ok(
    sql.includes('DELETE FROM evidence e WHERE e.submission_id = v_submission_id AND e.round_number = target_round;') ||
    sql.includes('DELETE FROM evidence WHERE evidence.submission_id = v_submission_id AND round_number = target_round;'),
    'submit_evidence must only clean up the active round on overwriting with disambiguated variable, preserving prior rounds'
  );
});

test('evidence and submission entities support round numbers', () => {
  const evidence: Evidence = {
    id: 'evi-1',
    submissionId: 'sub-1',
    roundNumber: 2,
    imageUrl: 'https://example.com/img2.jpg',
    cloudinaryPublicId: 'pub2',
    createdAt: new Date(),
  };
  assert.equal(evidence.roundNumber, 2);

  const sub: Submission = {
    id: 'sub-1',
    boothId: 'b-1',
    checklistItemId: 'cli-1',
    currentRound: 2,
    status: SubmissionStatus.SUBMITTED,
    createdAt: new Date(),
    updatedAt: new Date(),
    evidence: [
      {
        id: 'evi-1',
        submissionId: 'sub-1',
        roundNumber: 1,
        imageUrl: 'https://example.com/round1.jpg',
        cloudinaryPublicId: 'pub1',
        createdAt: new Date(),
      },
      evidence,
    ],
  };
  assert.equal(sub.currentRound, 2);
  assert.equal(sub.evidence?.length, 2);

  // Grouping by round
  const grouped = new Map<number, Evidence[]>();
  sub.evidence?.forEach((item) => {
    const r = item.roundNumber || 1;
    if (!grouped.has(r)) grouped.set(r, []);
    grouped.get(r)!.push(item);
  });

  assert.equal(grouped.get(1)?.length, 1);
  assert.equal(grouped.get(2)?.length, 1);
  assert.equal(grouped.get(1)?.[0].imageUrl, 'https://example.com/round1.jpg');
  assert.equal(grouped.get(2)?.[0].imageUrl, 'https://example.com/img2.jpg');
});

test('i18n operations dictionaries contain all round and comparison mode keys with full parity', () => {
  const vi = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/vi/operations.json'), 'utf8')
  );
  const en = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'messages/en/operations.json'), 'utf8')
  );

  const requiredRoundKeys = [
    'roundTabLatest',
    'roundTabHistorical',
    'roundCountBadge',
    'btnCompareMode',
    'btnExitCompare',
    'comparePreviousTitle',
    'compareCurrentTitle',
    'compareRevisionReason',
    'compareFieldNotes',
    'roundBadge',
    'historicalRoundWarning',
  ];

  for (const key of requiredRoundKeys) {
    assert.ok(vi.approvals[key], `vi.approvals must define ${key}`);
    assert.ok(en.approvals[key], `en.approvals must define ${key}`);
  }
});
