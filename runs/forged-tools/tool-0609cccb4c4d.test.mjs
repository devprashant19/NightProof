import assert from 'node:assert/strict';
import { transformSource } from './tool-0609cccb4c4d.mjs';

const sample = "import { axios_legacy } from 'axios';\nexport const run = () => axios_legacy();";
const res = transformSource(sample);
assert.equal(res.changed, true);
assert.ok(res.source.includes('axios_vNext'));
assert.ok(!res.source.includes('axios_legacy'));

const unchanged = transformSource('export const noop = 1;');
assert.equal(unchanged.changed, false);
console.log('FORGE_EMPOWERMENT_OK');
