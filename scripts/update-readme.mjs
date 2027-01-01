// Rewrites the status block in README.md from a real test run and installed versions.
//   node scripts/update-readme.mjs          update the block
//   node scripts/update-readme.mjs --check  fail if the block is stale or a test fails
// The output has no dates, so the same code always produces the same block.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const START = '<!-- status:start -->';
const END = '<!-- status:end -->';
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const checkOnly = process.argv.includes('--check');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function runTests(vitest) {
  const dir = mkdtempSync(join(tmpdir(), 'readme-status-'));
  const report = join(dir, 'tests.json');
  try {
    const run = spawnSync(process.execPath, [vitest, 'run', '--reporter=json', `--outputFile=${report}`], {
      cwd: root,
      encoding: 'utf8',
      // Below the 60 s allowed to the Claude Code hook, so a hung run ends first.
      timeout: 55_000,
    });
    if (run.error || !existsSync(report)) {
      throw new Error(`The test run produced no report: ${run.error?.message ?? run.stderr}`);
    }
    const result = readJson(report);
    return {
      passed: result.numPassedTests,
      total: result.numTotalTests,
      files: result.testResults.length,
      ok: result.success === true,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function versions(names) {
  return names
    .map((name) => `${name} ${readJson(join(root, 'node_modules', name, 'package.json')).version}`)
    .join(', ');
}

const vitest = join(root, 'node_modules', 'vitest', 'vitest.mjs');
if (!existsSync(vitest)) {
  console.log('README status skipped: run npm install first.');
  process.exit(checkOnly ? 1 : 0);
}

const pkg = readJson(join(root, 'package.json'));
const tests = runTests(vitest);
const block = [
  START,
  '| Item | Current value |',
  '| --- | --- |',
  `| Version | ${pkg.version} |`,
  `| Tests | ${tests.passed} of ${tests.total} passing in ${tests.files} files |`,
  `| Runtime dependencies | ${versions(Object.keys(pkg.dependencies ?? {}))} |`,
  `| Build and test tools | ${versions(['vite', 'typescript', 'vitest'])} |`,
  END,
].join('\n');

const readmePath = join(root, 'README.md');
const readme = readFileSync(readmePath, 'utf8').replace(/\r\n/g, '\n');
const from = readme.indexOf(START);
const to = readme.indexOf(END);
if (from === -1 || to < from) {
  console.error('README.md has no status markers.');
  process.exit(1);
}
const next = readme.slice(0, from) + block + readme.slice(to + END.length);

if (checkOnly) {
  if (next !== readme || !tests.ok) {
    console.error(tests.ok ? 'README status is stale: run npm run readme.' : 'Tests are failing.');
    process.exit(1);
  }
  console.log('README status is current.');
} else if (next !== readme) {
  writeFileSync(readmePath, next);
  console.log('README status updated.');
}

// A failing run is written down truthfully, and still reported as a failure.
if (!checkOnly && !tests.ok) {
  console.error('Tests are failing.');
  process.exitCode = 1;
}
