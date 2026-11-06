import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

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

test('camera-uploader component implements geolocation and canvas watermarking', () => {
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

