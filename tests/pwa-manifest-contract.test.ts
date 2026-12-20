import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import manifest from '../src/app/manifest';

test('manifest returns correct PWA properties for standalone mobile launch', () => {
  const config = manifest();
  assert.equal(config.display, 'standalone');
  assert.equal(config.start_url, '/dashboard');
  assert.equal(config.background_color, '#f4f4f6');
  assert.equal(config.theme_color, '#18181b');
  assert.ok(Array.isArray(config.icons) && config.icons.length >= 3);

  const icon192 = config.icons.find((i) => i.sizes === '192x192');
  assert.ok(icon192, 'Manifest must have 192x192 icon');
  const icon512 = config.icons.find((i) => i.sizes === '512x512' && i.purpose !== 'maskable');
  assert.ok(icon512, 'Manifest must have 512x512 standard icon');
  const maskable512 = config.icons.find((i) => i.sizes === '512x512' && i.purpose === 'maskable');
  assert.ok(maskable512, 'Manifest must have 512x512 maskable icon');

  const expectedAssetPaths = [
    'public/icons/icon-192x192.png',
    'public/icons/icon-512x512.png',
    'public/icons/maskable-icon-512x512.png',
    'public/icons/apple-touch-icon.png',
  ];
  for (const rel of expectedAssetPaths) {
    const abs = path.resolve(process.cwd(), rel);
    assert.ok(fs.existsSync(abs), `${rel} must exist`);
    const buf = fs.readFileSync(abs);
    assert.deepEqual(
      Array.from(buf.subarray(0, 8)),
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      `${rel} must be a valid PNG image`
    );
  }
});
