import test from 'node:test';
import assert from 'node:assert/strict';
import { formatBogotaDateTime } from '../src/utils/format.js';

test('formats notification timestamps in Bogota time', () => {
  assert.match(
    formatBogotaDateTime('2026-12-03T02:00:00.000Z'),
    /^2\/12\/2026, 9:00 p\. m\.$/,
  );
});
