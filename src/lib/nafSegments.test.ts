import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NAF_SEGMENTS,
  findSegmentByName,
  findSegmentBySlug,
  formatBdt,
  formatSegmentOptionLabel,
  groupSegmentsByCategory,
  isValidDriveLink,
  normalizeSegmentItems,
  slugifySegment,
} from './nafSegments';

test('default segments match exact 8 indoor and 4 outdoor segments with fees and upload flags', () => {
  const { indoor, outdoor } = groupSegmentsByCategory(DEFAULT_NAF_SEGMENTS);
  assert.equal(indoor.length, 8);
  assert.equal(outdoor.length, 4);

  assert.deepEqual(
    indoor.map((s) => [s.name, s.fee, s.needsFileUpload]),
    [
      ['Lensation', 200, true],
      ['Glyph Matrix', 200, false],
      ['Scrap Book', 200, false],
      ['Pin Point on Map', 200, false],
      ['Wall Magazine', 300, false],
      ['Survival Saga', 200, false],
      ['Tetris', 150, false],
      ['Hidden Object Quest', 150, false],
    ]
  );

  assert.deepEqual(
    outdoor.map((s) => [s.name, s.fee, s.needsFileUpload]),
    [
      ['Obstacle Ground', 300, false],
      ['Tic Tac Toe', 200, false],
      ['Blitz Ball', 300, false],
      ['Bingo', 150, false],
    ]
  );
});

test('formatBdt and option labels format BDT amounts cleanly', () => {
  assert.equal(formatBdt(200), '৳200');
  assert.equal(formatBdt(300), '৳300');
  assert.equal(formatBdt(150), '৳150');
  assert.equal(formatBdt(0), 'Free');
  assert.equal(
    formatSegmentOptionLabel({
      slug: 'wall-magazine',
      name: 'Wall Magazine',
      category: 'indoor',
      fee: 300,
      needsFileUpload: false,
    }),
    'Wall Magazine — ৳300'
  );
});

test('normalizeSegmentItems handles structured objects, upload flags, dedupes, clamps fees, and falls back safely', () => {
  const normalized = normalizeSegmentItems([
    { name: 'Lensation', category: 'indoor', fee: 200 },
    { name: 'lensation', category: 'outdoor', fee: 500 },
    { name: 'Obstacle Ground', category: 'outdoor', fee: 300.4, needsFileUpload: true },
    { name: 'Invalid Negative', category: 'invalid', fee: -10 },
    { name: '   ', category: 'indoor', fee: 100 },
  ]);

  assert.equal(normalized.length, 3);
  assert.equal(normalized[0].slug, 'lensation');
  assert.equal(normalized[0].fee, 200);
  assert.equal(normalized[0].needsFileUpload, true);
  assert.equal(normalized[1].slug, 'obstacle-ground');
  assert.equal(normalized[1].category, 'outdoor');
  assert.equal(normalized[1].fee, 300);
  assert.equal(normalized[1].needsFileUpload, true);
  assert.equal(normalized[2].category, 'indoor');
  assert.equal(normalized[2].fee, 0);
  assert.equal(normalized[2].needsFileUpload, false);
  assert.equal(normalizeSegmentItems([]).length, 12);
});

test('slugifySegment, findSegmentByName, and findSegmentBySlug work consistently', () => {
  assert.equal(slugifySegment('Pin Point on Map'), 'pin-point-on-map');
  assert.equal(slugifySegment('  Hidden Object Quest! '), 'hidden-object-quest');
  assert.equal(findSegmentByName(DEFAULT_NAF_SEGMENTS, '  blitz ball ')?.slug, 'blitz-ball');
  assert.equal(findSegmentBySlug(DEFAULT_NAF_SEGMENTS, 'lensation')?.needsFileUpload, true);
  assert.equal(findSegmentByName(DEFAULT_NAF_SEGMENTS, 'Unknown'), undefined);
  assert.equal(findSegmentBySlug(DEFAULT_NAF_SEGMENTS, 'unknown'), undefined);
});

test('isValidDriveLink only permits https Google Drive / Docs / Photos URLs', () => {
  assert.equal(isValidDriveLink('https://drive.google.com/file/d/abc123/view'), true);
  assert.equal(isValidDriveLink('https://docs.google.com/document/d/abc'), true);
  assert.equal(isValidDriveLink('https://photos.google.com/share/xyz'), true);
  assert.equal(isValidDriveLink('http://drive.google.com/file/d/abc'), false);
  assert.equal(isValidDriveLink('https://evil.example.com/drive.google.com'), false);
  assert.equal(isValidDriveLink('javascript:alert(1)'), false);
  assert.equal(isValidDriveLink(''), false);
});
