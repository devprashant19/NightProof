import assert from 'node:assert/strict';
import { transformSource } from './tool-6c6c4da98cba.mjs';

const sample = "import { next_legacy } from 'next';\nexport const run = () => next_legacy();";
const res = transformSource(sample);
assert.equal(res.changed, true);
assert.ok(res.source.includes('next_vNext'));
assert.ok(!res.source.includes('next_legacy'));

const unchanged = transformSource('export const noop = 1;');
assert.equal(unchanged.changed, false);
console.log('FORGE_EMPOWERMENT_OK');
