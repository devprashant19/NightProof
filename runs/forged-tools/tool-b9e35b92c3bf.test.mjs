import assert from 'node:assert/strict';
import { transformSource } from './tool-b9e35b92c3bf.mjs';

const sample = "import { fastify_legacy } from 'fastify';\nexport const run = () => fastify_legacy();";
const res = transformSource(sample);
assert.equal(res.changed, true);
assert.ok(res.source.includes('fastify_vNext'));
assert.ok(!res.source.includes('fastify_legacy'));

const unchanged = transformSource('export const noop = 1;');
assert.equal(unchanged.changed, false);
console.log('FORGE_EMPOWERMENT_OK');
