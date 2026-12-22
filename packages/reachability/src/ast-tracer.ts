import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { Project, SyntaxKind, type SourceFile } from 'ts-morph';
import { sha256Hex } from '@nightproof/core';

export type AstReachabilityVerdict =
  | 'UNREACHABLE'
  | 'REACHABLE'
  | 'INDETERMINATE_ESCALATE';

export interface CallChainHop {
  file: string;
  line: number;
  symbol: string;
  kind: 'import' | 'require' | 'dynamic_import' | 'eval_or_proxy' | 'call';
}

export interface AstReachabilityReport {
  packageName: string;
  verdict: AstReachabilityVerdict;
  scannedFiles: number;
  entrypointCount: number;
  impactedFiles: number;
  astFanIn: number;
  avgComplexity: number;
  astDigest: string;
  callChains: CallChainHop[];
  indeterminateReason: string | null;
}

interface IndexedImport {
  specifier: string;
  line: number;
  symbol: string;
  kind: CallChainHop['kind'];
}

interface IndexedFile {
  relPath: string;
  complexity: number;
  imports: IndexedImport[];
  dynamicIndirections: Array<{ line: number; reason: string }>;
}

export interface RepoAstIndex {
  repoDir: string;
  scannedFiles: number;
  entrypointCount: number;
  filesListDigest: string;
  files: IndexedFile[];
}

const ENTRYPOINT_PATTERN =
  /(?:^|[/\\])(main|index|server|app|cli|route|controller|handler)\.(ts|tsx|js|jsx|mts|cts)$/i;

function collectSourceFiles(rootDir: string): string[] {
  const results: string[] = [];
  const skip = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage', '.worktrees']);

  function walk(dir: string): void {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx|js|jsx|mts|cts|mjs|cjs)$/i.test(entry.name) && !entry.name.endsWith('.d.ts')) {
        results.push(full);
      }
    }
  }

  walk(rootDir);
  return results.sort((a, b) => a.localeCompare(b));
}

function estimateCyclomaticComplexity(sf: SourceFile): number {
  let branches = 1;
  sf.forEachDescendant((node) => {
    const kind = node.getKind();
    if (
      kind === SyntaxKind.IfStatement ||
      kind === SyntaxKind.ForStatement ||
      kind === SyntaxKind.ForOfStatement ||
      kind === SyntaxKind.ForInStatement ||
      kind === SyntaxKind.WhileStatement ||
      kind === SyntaxKind.CaseClause ||
      kind === SyntaxKind.CatchClause ||
      kind === SyntaxKind.ConditionalExpression
    ) {
      branches += 1;
    }
  });
  return branches;
}

function matchesPackage(specifier: string, targetPkg: string): boolean {
  return specifier === targetPkg || specifier.startsWith(`${targetPkg}/`);
}

/**
 * Parse all TypeScript/JavaScript source files in a repository once into an in-memory
 * AST import & complexity index so multi-CVE scanning scales linearly.
 */
export function buildRepoAstIndex(repoDir: string, maxFiles = 400): RepoAstIndex {
  const candidates = collectSourceFiles(repoDir);
  const filePaths = candidates.slice(0, maxFiles);
  const project = new Project({
    skipAddingFilesFromTsConfig: true,
    compilerOptions: { allowJs: true, checkJs: false },
  });

  const sourceFiles: SourceFile[] = [];
  for (const f of filePaths) {
    try {
      sourceFiles.push(project.addSourceFileAtPath(f));
    } catch {
      // Skip malformed non-standard files
    }
  }

  const loaded = new Set(sourceFiles.map(sf => resolve(sf.getFilePath())));
  const entrypoints = sourceFiles.filter((sf) => ENTRYPOINT_PATTERN.test(sf.getFilePath()));
  const indexedFiles: IndexedFile[] = [];

  for (const sf of sourceFiles) {
    const relPath = relative(repoDir, sf.getFilePath()).replace(/\\/g, '/');
    const imports: IndexedImport[] = [];
    const dynamicIndirections: Array<{ line: number; reason: string }> = [];

    for (const imp of sf.getImportDeclarations()) {
      if (imp.isTypeOnly()) continue;
      const spec = imp.getModuleSpecifierValue();
      const importedNames = imp.getNamedImports().map((n) => n.getName());
      const defName = imp.getDefaultImport()?.getText();
      const nsName = imp.getNamespaceImport()?.getText();
      const symbol = [...importedNames, defName, nsName].filter(Boolean).join(', ') || spec;
      imports.push({
        specifier: spec,
        line: imp.getStartLineNumber(),
        symbol,
        kind: 'import',
      });
    }

    for (const declaration of sf.getExportDeclarations()) {
      if (declaration.isTypeOnly()) continue;
      const specifier = declaration.getModuleSpecifierValue();
      if (specifier) imports.push({
        specifier, line: declaration.getStartLineNumber(), symbol: specifier, kind: 'import',
      });
    }

    sf.forEachDescendant((node) => {
      if (!node.isKind(SyntaxKind.CallExpression)) return;
      const expr = node.getExpression().getText();
      const args = node.getArguments();
      if (expr === 'require' || expr === 'import') {
        const arg0 = args[0];
        if (arg0 && arg0.isKind(SyntaxKind.StringLiteral)) {
          const val = arg0.getLiteralValue();
          imports.push({
            specifier: val,
            line: node.getStartLineNumber(),
            symbol: val,
            kind: expr === 'require' ? 'require' : 'dynamic_import',
          });
        } else {
          dynamicIndirections.push({
            line: node.getStartLineNumber(),
            reason: `Non-literal ${expr}() in ${relPath}:${node.getStartLineNumber()}`,
          });
        }
      } else if (expr === 'eval' || expr === 'Function') {
        dynamicIndirections.push({
          line: node.getStartLineNumber(),
          reason: `Dynamic ${expr}() evaluation in ${relPath}:${node.getStartLineNumber()}`,
        });
      }
    });

    for (const {specifier, line} of imports) {
      if (!/^\.{1,2}\//.test(specifier)) continue;
      const target = resolve(dirname(sf.getFilePath()), specifier);
      const stem = target.replace(/\.[cm]?jsx?$/, '');
      const found = loaded.has(target) || ['ts','tsx','js','jsx','mjs','cjs','mts','cts'].some(ext =>
        loaded.has(stem + '.' + ext) || loaded.has(join(target, 'index.' + ext)));
      if (!found) dynamicIndirections.push({line, reason: `Unresolved local module in ${relPath}:${line}`});
    }
    if (sourceFiles.length < candidates.length) {
      dynamicIndirections.push({line: 1, reason: 'Incomplete source index'});
    }
    indexedFiles.push({
      relPath,
      complexity: estimateCyclomaticComplexity(sf),
      imports,
      dynamicIndirections,
    });
  }

  return {
    repoDir,
    scannedFiles: sourceFiles.length,
    entrypointCount: Math.max(entrypoints.length, sourceFiles.length > 0 ? 1 : 0),
    filesListDigest: sha256Hex(indexedFiles.map((f) => f.relPath).join('\n')).slice(0, 16),
    files: indexedFiles,
  };
}

/**
 * Query a pre-built RepoAstIndex for a specific npm package in <1ms.
 */
export function tracePackageFromIndex(
  index: RepoAstIndex,
  packageName: string,
  strictAbstention = true,
): AstReachabilityReport {
  const callChains: CallChainHop[] = [];
  const impactedFileSet = new Set<string>();
  let totalComplexity = 0;
  let dynamicReason: string | null = index.scannedFiles === 0 ? 'No source files indexed' : null;

  for (const file of index.files) {
    let fileImpacted = false;
    for (const imp of file.imports) {
      if (matchesPackage(imp.specifier, packageName)) {
        fileImpacted = true;
        callChains.push({
          file: file.relPath,
          line: imp.line,
          symbol: imp.symbol,
          kind: imp.kind,
        });
      }
    }
    if (!dynamicReason && file.dynamicIndirections.length > 0) {
      dynamicReason = file.dynamicIndirections[0]!.reason;
    }
    if (fileImpacted) {
      impactedFileSet.add(file.relPath);
      totalComplexity += file.complexity;
    }
  }

  const astDigest = sha256Hex(`${index.filesListDigest}|${packageName}`).slice(0, 16);

  let verdict: AstReachabilityVerdict = 'UNREACHABLE';
  if (callChains.length > 0) {
    verdict = 'REACHABLE';
  } else if (dynamicReason && strictAbstention) {
    verdict = 'INDETERMINATE_ESCALATE';
  }

  const impactedFiles = impactedFileSet.size;
  const avgComplexity = impactedFiles > 0 ? Number((totalComplexity / impactedFiles).toFixed(2)) : 1;

  return {
    packageName,
    verdict,
    scannedFiles: index.scannedFiles,
    entrypointCount: index.entrypointCount,
    impactedFiles,
    astFanIn: Math.max(1, callChains.length),
    avgComplexity,
    astDigest,
    callChains,
    indeterminateReason: verdict === 'INDETERMINATE_ESCALATE' ? dynamicReason : null,
  };
}

/**
 * Convenience single-package trace (parses repo once and queries package).
 */
export function tracePackageReachability(
  repoDir: string,
  packageName: string,
  strictAbstention = true,
): AstReachabilityReport {
  const index = buildRepoAstIndex(repoDir);
  return tracePackageFromIndex(index, packageName, strictAbstention);
}
