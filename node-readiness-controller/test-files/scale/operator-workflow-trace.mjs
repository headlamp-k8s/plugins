import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { loadPuppeteer, requireClusterContext } from './scale-common.mjs';

const execFileAsync = promisify(execFile);
const scriptDir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const puppeteer = loadPuppeteer(import.meta.url);

const BASE_URL = process.env.HEADLAMP_URL || 'http://localhost:4467';
const CLUSTER = requireClusterContext();
const NODE_NAME = process.argv[2] || 'kwok-node-0';
const RULE_NAME = process.argv[3] || 'ux-scale-1';
const CHROME_PATH = process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH;
const HARNESS = path.join(scriptDir, 'scale-harness.mjs');

function getApiSnapshot(nodeName, ruleName) {
  const nodeRes = spawnSync(
    'kubectl',
    ['--context', CLUSTER, 'get', 'node', nodeName, '-o', 'json'],
    {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    }
  );
  const nreRes = spawnSync(
    'kubectl',
    ['--context', CLUSTER, 'get', 'nodereadinessevaluation', nodeName, '-o', 'json'],
    {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    }
  );
  if (nodeRes.status !== 0) {
    throw new Error(`kubectl get node failed: ${nodeRes.stderr}`);
  }
  if (nreRes.status !== 0) {
    throw new Error(`kubectl get nodereadinessevaluation failed: ${nreRes.stderr}`);
  }
  const node = JSON.parse(nodeRes.stdout);
  const nre = JSON.parse(nreRes.stdout);
  const calicoCond = (node.status?.conditions ?? []).find(
    c => c.type === 'network.k8s.io/CalicoReady'
  );
  const ruleEntry = (nre.status?.rules ?? []).find(r => r.ruleName === ruleName);

  return {
    capturedAt: new Date().toISOString(),
    nodeConditionCalicoReady: calicoCond
      ? {
          status: calicoCond.status,
          reason: calicoCond.reason,
          lastTransitionTime: calicoCond.lastTransitionTime,
        }
      : null,
    nodeTaintsCount: (node.spec?.taints ?? []).length,
    nreResourceVersion: nre.metadata?.resourceVersion,
    nreState: nre.status?.state,
    nreRuleCount: (nre.status?.rules ?? []).length,
    inspectedRule: ruleEntry
      ? {
          ruleName: ruleEntry.ruleName,
          ruleStatus: ruleEntry.ruleStatus,
          taintStatus: ruleEntry.taintStatus,
          taintKey: ruleEntry.taintKey,
          reason: ruleEntry.reason,
          lastEvaluatedAt: ruleEntry.lastEvaluatedAt,
          taintAddedAt: ruleEntry.taintAddedAt,
          taintRemovedAt: ruleEntry.taintRemovedAt,
          conditions: (ruleEntry.readinessConditions ?? []).map(c => ({
            type: c.type,
            currentStatus: c.currentStatus,
            requiredStatus: c.requiredStatus,
          })),
        }
      : null,
  };
}

async function readUiSnapshot(page, ruleName) {
  return page.evaluate(targetRule => {
    const bodyText = document.body.textContent || '';
    const drawerContent = document.querySelector(`#rule-eval-${targetRule}-content`);
    const drawerHeader = document.querySelector(`#rule-eval-${targetRule}-header`);
    const expanded = drawerHeader?.getAttribute('aria-expanded') === 'true';
    const rowStatuses = Array.from(
      document.querySelectorAll('[data-testid="status-label"], .MuiChip-root')
    )
      .map(el => (el.textContent || '').trim())
      .filter(Boolean);

    return {
      capturedAt: new Date().toISOString(),
      url: window.location.href,
      hasAvailable: bodyText.includes('Available') && !bodyText.includes('NotAvailable'),
      hasNotAvailable: bodyText.includes('NotAvailable'),
      summaryChips: rowStatuses.slice(0, 12),
      inspectedRuleExpanded: expanded,
      inspectedRuleHeaderText: drawerHeader?.textContent?.trim() || '',
      inspectedRuleDrawerText: drawerContent?.textContent?.trim() || '',
    };
  }, ruleName);
}

const launchOpts = {
  headless: true,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
};
if (CHROME_PATH) {
  launchOpts.executablePath = CHROME_PATH;
}

const browser = await puppeteer.launch(launchOpts);
let ctx = null;
let nodeMutated = false;

try {
  ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // 1. Open blocked worker Evaluation Details and expand failing rule drawer
  const tOpen0 = performance.now();
  await page.goto(`${BASE_URL}/c/${CLUSTER}/nrc/evaluations/${NODE_NAME}`, {
    waitUntil: 'load',
    timeout: 45000,
  });
  await page.waitForFunction(
    targetRule => {
      const text = document.body.textContent || '';
      return (
        text.includes('NotAvailable') &&
        Boolean(document.querySelector(`#rule-eval-${targetRule}-header`))
      );
    },
    { timeout: 30000 },
    RULE_NAME
  );
  await page.click(`#rule-eval-${RULE_NAME}-header`);
  await page.waitForFunction(
    targetRule => {
      const header = document.querySelector(`#rule-eval-${targetRule}-header`);
      const content = document.querySelector(`#rule-eval-${targetRule}-content`);
      return (
        header?.getAttribute('aria-expanded') === 'true' &&
        (content?.textContent || '').includes('Blocked at Last Evaluation')
      );
    },
    { timeout: 15000 },
    RULE_NAME
  );
  const openAndExpandMs = Math.round(performance.now() - tOpen0);

  const before = {
    ui: await readUiSnapshot(page, RULE_NAME),
    k8sApi: getApiSnapshot(NODE_NAME, RULE_NAME),
  };

  // 2. Flip Node condition CalicoReady=True with the detail page & drawer open
  const patchIssuedAt = new Date().toISOString();
  const tFlip0 = performance.now();
  nodeMutated = true;
  await execFileAsync('node', [HARNESS, 'flip-one', NODE_NAME, 'True'], {
    env: { ...process.env, CLUSTER_CONTEXT: CLUSTER },
  });

  // 3. Wait for the open UI page and expanded rule drawer to transition cleanly without reload
  await page.waitForFunction(
    targetRule => {
      const text = document.body.textContent || '';
      const headerText =
        document.querySelector(`#rule-eval-${targetRule}-header`)?.textContent || '';
      const contentText =
        document.querySelector(`#rule-eval-${targetRule}-content`)?.textContent || '';
      return (
        text.includes('Available') &&
        !text.includes('NotAvailable') &&
        headerText.includes('Satisfied') &&
        !headerText.includes('Unsatisfied') &&
        contentText.includes('Unblock Duration')
      );
    },
    { timeout: 30000 },
    RULE_NAME
  );
  const patchToUiUpdatedMs = Math.round(performance.now() - tFlip0);

  const after = {
    ui: await readUiSnapshot(page, RULE_NAME),
    k8sApi: getApiSnapshot(NODE_NAME, RULE_NAME),
  };

  // 4. Restore blocked baseline for clean cluster state
  await execFileAsync('node', [HARNESS, 'flip-one', NODE_NAME, 'False'], {
    env: { ...process.env, CLUSTER_CONTEXT: CLUSTER },
  });
  nodeMutated = false;

  const trace = {
    workerNode: NODE_NAME,
    inspectedRule: RULE_NAME,
    openAndExpandMs,
    patchIssuedAt,
    patchToUiUpdatedMs,
    before,
    after,
  };

  const outPath = process.env.OUT_JSON;
  if (outPath) {
    fs.writeFileSync(outPath, JSON.stringify(trace, null, 2) + '\n');
  }
  console.log(JSON.stringify(trace, null, 2));
} finally {
  try {
    if (nodeMutated) {
      await execFileAsync('node', [HARNESS, 'flip-one', NODE_NAME, 'False'], {
        env: { ...process.env, CLUSTER_CONTEXT: CLUSTER },
      });
    }
  } catch (restoreErr) {
    process.exitCode = 1;
    console.error('Failed to restore node readiness baseline:', restoreErr);
  } finally {
    try {
      await ctx?.close();
    } finally {
      await browser.close();
    }
  }
}
