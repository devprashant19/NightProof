import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const yes = 'REACHABLE', no = 'UNREACHABLE', unknown = 'UNKNOWN';
// Labels describe possible execution of a greeting, not mere imports.
export const inputs = [
  ['direct', yes, "import greet from 'hello'; greet()"],
  ['named', yes, "import { greet } from 'hello'; greet()"],
  ['alias', yes, "import { greet as g } from 'hello'; g()"],
  ['namespace', yes, "import * as h from 'hello'; h.greet()"],
  ['conditional', yes, "if (flag) require('hello').greet()"],
  ['commonjs', yes, "require('hello').greet()"],
  ['dynamic literal', yes, "import('hello').then(h => h.greet())"],
  ['optional', yes, "try { require('hello').greet() } catch {}"],
  ['local re-export', yes, "import { greet } from './other'; greet()", "export { greet } from 'hello'"],
  ['unused dependency', no, 'export const n = 1'],
  ['prefix collision', no, "require('hello-world').greet()"],
  ['unused import', no, "import { greet } from 'hello'; export const n = 1"],
  ['type only', no, "import type { Greeting } from 'hello'; export type G = Greeting"],
  ['unreferenced sibling', no, "export const n = 1", "require('hello').greet()"],
  ['unknown module', unknown, 'require(moduleName).greet()'],
  ['missing local source', unknown, "import { greet } from './missing'; greet()"],
  ['computed import', unknown, 'import(choice).then(h => h.greet())'],
];

export function score(rows) {
  const labels = [yes, no, unknown];
  const matrix = Object.fromEntries(labels.map(key => [key, {REACHABLE:0, UNREACHABLE:0, UNKNOWN:0}]));
  for (const {expected, actual} of rows) {
    if (!labels.includes(expected) || !labels.includes(actual)) throw new Error('Invalid verdict');
    matrix[expected][actual]++;
  }
  const ratio = (a,b) => b ? a/b : null;
  const count = key => rows.filter(r => r.expected === key).length;
  const tp = matrix[yes][yes], fp = matrix[no][yes];
  const abstained = rows.filter(r => r.actual === unknown).length;
  return {matrix, precision:ratio(tp,tp+fp), recall:ratio(tp,count(yes)),
    falsePositiveRate:ratio(fp,count(no)), falseNegativeRate:ratio(matrix[yes][no],count(yes)),
    coverage:ratio(rows.length-abstained,rows.length), abstention:ratio(abstained,rows.length),
    unsafeDismissals:matrix[unknown][no]+matrix[yes][no]};
}

export function benchmark(trace) {
  const rows = inputs.map(([name, expected, code, other]) => {
    const dir = mkdtempSync(join(tmpdir(),'np-eval-'));
    try {
      writeFileSync(join(dir,'index.ts'),code);
      if (other) writeFileSync(join(dir,'other.ts'),other);
      const {verdict,scannedFiles} = trace(dir,'hello',true);
      if (scannedFiles !== (other ? 2 : 1)) throw new Error('Incomplete fixture scan: '+name);
      return {name,expected,actual:verdict === 'INDETERMINATE_ESCALATE' ? unknown : verdict};
    } finally { rmSync(dir,{recursive:true,force:true}); }
  });
  return { rows, alertAll:score(rows.map(row=>({...row, actual:yes}))), strict:score(rows) };
}

export function segments(events) {
  const groups = [];
  for (const {message,ts} of events) {
    const match = /^\[ShiftAudit\] cycle=(\d+)\/(\d+)/.exec(message);
    if (!match) continue;
    const cycle = Number(match[1]), planned = Number(match[2]);
    let group = groups.at(-1);
    if (!group || group.last+1 !== cycle || group.planned !== planned) {
      group = {start:ts,first:cycle,planned};
      groups.push(group);
    }
    group.last = cycle;
    group.end = ts;
    group.seconds = Math.floor((Date.parse(ts)-Date.parse(group.start))/1000);
  }
  return groups;
}
