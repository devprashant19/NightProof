import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runChaosSoak } from '@nightproof/core';
export function readChaosArg(argv, flag, fallback) {
    const idx = argv.indexOf(flag);
    if (idx !== -1 && argv[idx + 1])
        return argv[idx + 1];
    return fallback;
}
export async function runChaosCli(argv = process.argv) {
    const kills = Math.max(1, Number(readChaosArg(argv, '--kills', '20')));
    const seed = Number(readChaosArg(argv, '--seed', '7'));
    const withoutReconcile = argv.includes('--without-reconcile');
    const defaultCsv = withoutReconcile
        ? resolve(process.cwd(), 'results', 'chaos-control.csv')
        : resolve(process.cwd(), 'results', 'chaos.csv');
    const writeCsv = !argv.includes('--no-csv');
    const csvPath = writeCsv ? resolve(process.cwd(), readChaosArg(argv, '--csv', defaultCsv)) : undefined;
    const summary = await runChaosSoak({ kills, seed, withoutReconcile, csvPath });
    console.log(JSON.stringify({
        mode: withoutReconcile ? 'negative-control-without-reconcile' : 'crash-safe-with-reconcile',
        kills: summary.rows.length,
        seed,
        totalRepeated: summary.totalRepeated,
        totalLost: summary.totalLost,
        csvPath: csvPath ?? null,
    }, null, 2));
    if (withoutReconcile && summary.totalRepeated === 0) {
        throw new Error('Negative control failed: disabling reconcile() produced 0 repeated writes');
    }
    if (!withoutReconcile && (summary.totalRepeated > 0 || summary.totalLost > 0)) {
        throw new Error(`Chaos soak regression: repeated=${summary.totalRepeated}, lost=${summary.totalLost}`);
    }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    runChaosCli().catch((err) => {
        console.error(err);
        process.exit(1);
    });
}
//# sourceMappingURL=chaos-soak.js.map