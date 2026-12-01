import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadPuppeteer, requireClusterContext } from './scale-common.mjs';

const puppeteer = loadPuppeteer(import.meta.url);

const BASE_URL = process.env.HEADLAMP_URL || 'http://localhost:4467';
const CLUSTER = requireClusterContext();
const NODE_NAME = process.argv[2] || 'kwok-node-0';
const CHROME_PATH = process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH;

const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const rules100 = Array.from({ length: 100 }, (_, i) => ({
  ruleName: `crd-bound-rule-${String(i).padStart(2, '0')}`,
  ruleUID: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  enforcementMode: 'continuous',
  conditionPolicy: 'allOf',
  ruleStatus: 'Unsatisfied',
  taintStatus: 'Present',
  taintKey: `readiness.k8s.io/bound-${i}`,
  taintEffect: 'NoSchedule',
  reason: 'ConditionsNotMet',
  message: 'Required condition False',
  firstEvaluatedAt: now,
  lastEvaluatedAt: now,
  taintObservedAt: now,
  taintAddedAt: now,
  readinessConditions: [
    { type: 'network.k8s.io/CalicoReady', requiredStatus: 'True', currentStatus: 'False' },
  ],
}));

const patchPath = path.join(os.tmpdir(), 'nrc-patch-100-rules.json');
fs.writeFileSync(
  patchPath,
  JSON.stringify({
    status: {
      state: 'NotAvailable',
      conditions: [
        {
          type: 'Evaluated',
          status: 'True',
          reason: 'AllRulesEvaluated',
          message: 'OK',
          lastTransitionTime: now,
        },
        {
          type: 'Available',
          status: 'False',
          reason: 'RulesUnsatisfied',
          message: '100 rules unsatisfied',
          lastTransitionTime: now,
        },
      ],
      rules: rules100,
    },
  })
);

const pRes = spawnSync(
  'kubectl',
  [
    '--context',
    CLUSTER,
    'patch',
    'nodereadinessevaluation',
    NODE_NAME,
    '--subresource=status',
    '--type=merge',
    '--patch-file',
    patchPath,
  ],
  { encoding: 'utf8' }
);
if (pRes.status !== 0) {
  throw new Error(pRes.stderr || pRes.stdout || `exit ${pRes.status}`);
}

const launchOpts = {
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
};
if (CHROME_PATH) {
  launchOpts.executablePath = CHROME_PATH;
}

const browser = await puppeteer.launch(launchOpts);

try {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const tD0 = performance.now();
  await page.goto(`${BASE_URL}/c/${CLUSTER}/nrc/evaluations/${NODE_NAME}`, {
    waitUntil: 'load',
    timeout: 45000,
  });
  await page.waitForFunction(
    () =>
      (document.body.textContent || '').includes('crd-bound-rule-00') &&
      (document.body.textContent || '').includes('+95 more'),
    { timeout: 30000 }
  );
  const evalDetail100Ms = Math.round(performance.now() - tD0);
  const evalCheck = await page.evaluate(() => ({
    domNodes: document.querySelectorAll('*').length,
    accordionsMounted: document.querySelectorAll('[id$="-header"][id^="rule-eval-"]').length,
    hasOverflowChip: (document.body.textContent || '').includes('+95 more'),
    hasPaginationText:
      (document.body.textContent || '').includes('1–25 of 100') ||
      (document.body.textContent || '').includes('1-25 of 100'),
  }));

  const filterInput = await page.$('input[aria-label="Filter evaluated rules by name"]');
  const tF0 = performance.now();
  await filterInput.type('crd-bound-rule-99');
  await page.waitForFunction(
    () => (document.body.textContent || '').includes('crd-bound-rule-99'),
    { timeout: 10000 }
  );
  const filterMs = Math.round(performance.now() - tF0);
  await page.click('#rule-eval-crd-bound-rule-99-header');
  await page.waitForFunction(
    () => (document.body.textContent || '').includes('Readiness Conditions Breakdown'),
    { timeout: 10000 }
  );

  const tN0 = performance.now();
  await page.goto(`${BASE_URL}/c/${CLUSTER}/nodes/${NODE_NAME}`, {
    waitUntil: 'load',
    timeout: 45000,
  });
  await page.waitForFunction(
    () =>
      (document.body.textContent || '').includes('Readiness Rules (100)') &&
      (document.body.textContent || '').includes('+95 more'),
    { timeout: 30000 }
  );
  const nativeNode100Ms = Math.round(performance.now() - tN0);
  const nativeCheck = await page.evaluate(() => ({
    domNodes: document.querySelectorAll('*').length,
    hasOverflowChip: (document.body.textContent || '').includes('+95 more'),
    tableRowsMounted: document.querySelectorAll('tbody tr').length,
  }));

  console.log(
    JSON.stringify({ evalDetail100Ms, evalCheck, filterMs, nativeNode100Ms, nativeCheck }, null, 2)
  );
} finally {
  await browser.close();
}
