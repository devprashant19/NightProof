'use client';

import { useState } from 'react';

export function BlastRadiusBreakdown() {
  const [impactedFiles, setImpactedFiles] = useState(3);
  const [astFanIn, setAstFanIn] = useState(4);
  const [sonarComplexity, setSonarComplexity] = useState(5);
  const [coveragePct, setCoveragePct] = useState(35);

  const coverageRatio = coveragePct / 100;
  const score = (impactedFiles * astFanIn * sonarComplexity * (1 - coverageRatio)).toFixed(2);

  return (
    <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Blast-Radius Priority Formula Explainer
          </h2>
          <p className="mt-1 font-mono text-xs text-slate-400">
            Blast-Radius = impacted_files × ast_fan_in × sonar_complexity × (1 - coverage)
          </p>
        </div>
        <div className="font-mono text-lg font-semibold text-emerald-400">
          Score: {score}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono">
        <label className="space-y-1.5">
          <span className="text-slate-400 block">impacted_files: {impactedFiles}</span>
          <input
            type="range"
            min={1}
            max={20}
            value={impactedFiles}
            onChange={(e) => setImpactedFiles(Number(e.target.value))}
            className="w-full accent-emerald-400"
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-slate-400 block">ast_fan_in: {astFanIn}</span>
          <input
            type="range"
            min={1}
            max={25}
            value={astFanIn}
            onChange={(e) => setAstFanIn(Number(e.target.value))}
            className="w-full accent-emerald-400"
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-slate-400 block">sonar_complexity: {sonarComplexity}</span>
          <input
            type="range"
            min={1}
            max={25}
            value={sonarComplexity}
            onChange={(e) => setSonarComplexity(Number(e.target.value))}
            className="w-full accent-emerald-400"
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-slate-400 block">test_coverage: {coveragePct}%</span>
          <input
            type="range"
            min={0}
            max={95}
            value={coveragePct}
            onChange={(e) => setCoveragePct(Number(e.target.value))}
            className="w-full accent-emerald-400"
          />
        </label>
      </div>
    </section>
  );
}
