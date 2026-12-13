/**
 * CI gate dùng chung scanner với MCP server (dogfooding):
 *   tsx src/scan.ts --secrets ../.. --wcag ../../apps/web/src
 * Thoát với mã 1 nếu có bất kỳ phát hiện nào -> GitHub Actions đánh fail.
 */
import { parseArgs } from 'node:util';
import { log } from './log.js';
import { scanEnvLeaks } from './scanners/envLeaks.js';
import { scanWcagButtons } from './scanners/wcagButtons.js';

const { values } = parseArgs({
  options: {
    secrets: { type: 'string', multiple: true, default: [] },
    wcag: { type: 'string', multiple: true, default: [] },
  },
});

let total = 0;

for (const dir of values.secrets) {
  const findings = await scanEnvLeaks(dir);
  total += findings.length;
  log(`check_env_leaks ${dir}: ${findings.length} finding(s)`);
  for (const f of findings) log(`  ✗ [${f.kind}] ${f.file}:${f.line} ${f.excerpt}`);
}

for (const dir of values.wcag) {
  const findings = await scanWcagButtons(dir);
  total += findings.length;
  log(`audit_wcag_buttons ${dir}: ${findings.length} violation(s)`);
  for (const f of findings) log(`  ✗ [${f.kind}] ${f.file}:${f.line} ${f.excerpt}`);
}

if (values.secrets.length + values.wcag.length === 0) {
  log('Usage: tsx src/scan.ts --secrets <dir> [--wcag <dir>]');
  process.exit(2);
}

log(total === 0 ? 'PASS: no findings' : `FAIL: ${total} finding(s)`);
process.exit(total === 0 ? 0 : 1);