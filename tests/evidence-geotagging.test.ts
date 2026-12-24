import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildWatermarkLines } from '../src/features/evidence/components/camera-uploader';

test('evidence geotagging migration exists and defines required columns and RPC', () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261106000001_evidence_geotagging_and_timestamp.sql'
  );
  assert.ok(fs.existsSync(migrationPath), 'Migration file must exist');

  const sql = fs.readFileSync(migrationPath, 'utf8');
  assert.ok(sql.includes('latitude DOUBLE PRECISION'), 'Must add latitude column');
  assert.ok(sql.includes('longitude DOUBLE PRECISION'), 'Must add longitude column');
  assert.ok(sql.includes('location_accuracy DOUBLE PRECISION'), 'Must add location_accuracy column');
  assert.ok(sql.includes('captured_at TIMESTAMPTZ'), 'Must add captured_at column');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.submit_evidence'), 'Must update submit_evidence RPC');
});

test('camera-uploader component implements geolocation, canvas watermarking, and supervisorName prop', () => {
  const uploaderPath = path.resolve(
    process.cwd(),
    'src/features/evidence/components/camera-uploader.tsx'
  );
  const content = fs.readFileSync(uploaderPath, 'utf8');

  assert.ok(content.includes('navigator.geolocation'), 'Must use browser geolocation API');
  assert.ok(content.includes('compressAndWatermarkImage'), 'Must implement watermark burning on canvas');
  assert.ok(content.includes('ctx.fillRect'), 'Must draw watermark background banner on canvas');
  assert.ok(content.includes('ctx.fillText'), 'Must render text onto canvas');
  assert.ok(content.includes('latitude: geo.latitude'), 'Must attach latitude to captured photos');
  assert.ok(content.includes('supervisorName?: string'), 'CameraUploaderProps must accept supervisorName');
  assert.ok(content.includes('buildWatermarkLines'), 'compressAndWatermarkImage must use buildWatermarkLines');
});

test('buildWatermarkLines renders GMT+7 timestamp, GPS, booth/location, and optional supervisorName', () => {
  const capturedDate = new Date('2026-12-24T03:30:45.000Z');
  const geo = { latitude: 10.776889, longitude: 106.700806, accuracy: 15 };

  const linesWithSupervisor = buildWatermarkLines({
    capturedDate,
    geo,
    boothName: 'Booth A1',
    locationName: 'AEON Mall',
    supervisorName: 'Nguyen Van A',
  });

  assert.equal(linesWithSupervisor.length, 4);
  assert.ok(linesWithSupervisor[0].startsWith('🕒 ') && linesWithSupervisor[0].includes('(GMT+7)'));
  assert.equal(linesWithSupervisor[1], '📍 GPS: 10.776889, 106.700806 (±15m)');
  assert.equal(linesWithSupervisor[2], '🏢 Booth A1 • AEON Mall');
  assert.equal(linesWithSupervisor[3], '👤 Nguyen Van A');

  const linesWithoutSupervisor = buildWatermarkLines({
    capturedDate,
    geo,
    boothName: 'Booth A1',
    locationName: 'AEON Mall',
    supervisorName: '   ',
  });
  assert.equal(linesWithoutSupervisor.length, 3);

  const linesMinimal = buildWatermarkLines({
    capturedDate,
    geo: { latitude: null, longitude: null, accuracy: null },
  });
  assert.equal(linesMinimal.length, 2);
  assert.ok(linesMinimal[1].includes('📍 GPS:'));
});

test('supervision and location submit pages forward supervisorName to CameraUploader', () => {
  const supPage = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/(dashboard)/campaigns/supervision/[id]/page.tsx'),
    'utf8'
  );
  assert.ok(supPage.includes('supervisorName'), 'SupervisionDetailPage must pass supervisorName');

  const submitPage = fs.readFileSync(
    path.resolve(process.cwd(), 'src/app/(dashboard)/locations/[id]/submit/page.tsx'),
    'utf8'
  );
  assert.ok(submitPage.includes('supervisorName'), 'LocationSubmitPage must pass supervisorName');
});

test('review-panel component includes Google Maps link for geotagged photos', () => {
  const panelPath = path.resolve(
    process.cwd(),
    'src/features/approvals/components/review-panel.tsx'
  );
  const content = fs.readFileSync(panelPath, 'utf8');

  assert.ok(content.includes('google.com/maps?q='), 'Must provide Google Maps link with coordinates');
  assert.ok(content.includes('target="_blank"'), 'Must open maps in new tab');
  assert.ok(content.includes('rel="noopener noreferrer"'), 'Must secure external link');
});

test('submission actions preserve geotagging coordinates', () => {
  const actionPath = path.resolve(
    process.cwd(),
    'src/features/submissions/actions/submission-actions.ts'
  );
  const content = fs.readFileSync(actionPath, 'utf8');

  assert.ok(content.includes('latitude: typeof photo.latitude === \'number\''), 'Must validate and pass latitude');
  assert.ok(content.includes('longitude: typeof photo.longitude === \'number\''), 'Must validate and pass longitude');
  assert.ok(content.includes('capturedAt: photo.capturedAt'), 'Must preserve capture timestamp');
});

