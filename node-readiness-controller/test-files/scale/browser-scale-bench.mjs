import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { loadPuppeteer, requireClusterContext } from './scale-common.mjs';

const execFileAsync = promisify(execFile);
const scriptDir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const puppeteer = loadPuppeteer(import.meta.url);

const BASE_URL = process.env.HEADLAMP_URL || 'http://localhost:4467';
const CLUSTER = requireClusterContext();
const TIER = Number(process.argv[2] || 100);
const SEEDED_MODE = process.argv.includes('--seeded');
const NON_KWOK_NODES = Number(process.env.NON_KWOK_NODES || 3);
const TOTAL_NRES_EXPECTED = TIER + NON_KWOK_NODES;
const HARNESS = path.join(scriptDir, 'scale-harness.mjs');
const CHROME_PATH = process.env.PUPPETEER_EXECUTABLE_PATH || process.env.CHROME_PATH;

function stats(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  return {
    samples: arr.map(n => Math.round(n)),
    median: Math.round(sorted[Math.floor(sorted.length / 2)]),
    worst: Math.round(sorted[sorted.length - 1]),
  };
}

async function openFreshPage(browser) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const cdp = await page.createCDPSession();
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Performance.enable');
  return { ctx, page, cdp };
}

async function waitForEvalListCount(page, minTotal) {
  await page.waitForFunction(
    expected => {
      const rows = document.querySelectorAll('tbody tr').length;
      const text = document.body.textContent || '';
      const m = text.match(/\bof\s+(\d[\d,]*)/i);
      const total = m ? Number(m[1].replace(/,/g, '')) : rows;
      return rows > 0 && total >= expected;
    },
    { timeout: 120000 },
    minTotal
  );
}

async function measureCold(browser) {
  const evalCold = [];
  const evalBytes = [];
  const overviewCold = [];
  const rulesCold = [];
  let mountedBodyRows = 0;
  let evalDomNodes = 0;
  let ruleListDecodedBytes = 0;

  for (let i = 0; i < 3; i++) {
    // 1. Cold Overview
    {
      const { ctx, page } = await openFreshPage(browser);
      try {
        const tOv0 = performance.now();
        await page.goto(`${BASE_URL}/c/${CLUSTER}/nrc`, { waitUntil: 'load', timeout: 45000 });
        await page.waitForFunction(
          () => {
            const t = document.body.textContent || '';
            return t.includes('Total Rules') && t.includes('Explore All Rules (20)');
          },
          { timeout: 45000 }
        );
        overviewCold.push(performance.now() - tOv0);
      } finally {
        await ctx.close();
      }
    }

    // 2. Cold Rules List
    {
      const { ctx: rCtx, page: rPage } = await openFreshPage(browser);
      try {
        const tR0 = performance.now();
        await rPage.goto(`${BASE_URL}/c/${CLUSTER}/nrc/rules`, {
          waitUntil: 'load',
          timeout: 45000,
        });
        await rPage.waitForFunction(
          () =>
            document.querySelectorAll('tbody tr').length >= 10 &&
            (document.body.textContent || '').includes('ux-scale-'),
          { timeout: 45000 }
        );
        rulesCold.push(performance.now() - tR0);
        const rRes = await rPage.evaluate(() =>
          performance
            .getEntriesByType('resource')
            .filter(e => e.name.includes('nodereadinessrules') && !e.name.includes('watch'))
            .map(e => ({ name: e.name, transfer: e.transferSize, decoded: e.decodedBodySize }))
        );
        if (rRes.length > 0) {
          ruleListDecodedBytes = Math.max(ruleListDecodedBytes, ...rRes.map(r => r.decoded || 0));
        }
      } finally {
        await rCtx.close();
      }
    }

    // 3. Cold Evaluations List in fresh context
    {
      const { ctx: eCtx, page: ePage } = await openFreshPage(browser);
      try {
        const tE0 = performance.now();
        await ePage.goto(`${BASE_URL}/c/${CLUSTER}/nrc/evaluations`, {
          waitUntil: 'load',
          timeout: 60000,
        });
        await waitForEvalListCount(ePage, TIER);
        evalCold.push(performance.now() - tE0);
        await new Promise(r => setTimeout(r, 800));

        const info = await ePage.evaluate(() => {
          const rows = document.querySelectorAll('tbody tr').length;
          const domNodes = document.querySelectorAll('*').length;
          const res = performance
            .getEntriesByType('resource')
            .filter(e => e.name.includes('nodereadinessevaluations') && !e.name.includes('watch'))
            .map(e => ({ name: e.name, transfer: e.transferSize, decoded: e.decodedBodySize }));
          return { rows, domNodes, res };
        });
        mountedBodyRows = info.rows;
        evalDomNodes = info.domNodes;
        if (info.res.length > 0) {
          evalBytes.push(Math.max(...info.res.map(r => r.decoded || r.transfer || 0)));
        }
      } finally {
        await eCtx.close();
      }
    }
  }

  return {
    overviewColdMs: stats(overviewCold),
    rulesColdMs: stats(rulesCold),
    ruleListDecodedBytes,
    evalColdMs: stats(evalCold),
    evalDecodedBytes: evalBytes.length ? stats(evalBytes).median : null,
    mountedBodyRows,
    evalDomNodes,
  };
}

async function getTableSearchInput(page) {
  let input = await page.$('#table-search-field');
  if (!input) {
    await page.evaluate(() =>
      document.querySelector('button[aria-label="Show/Hide search"]')?.click()
    );
    await page.waitForFunction(
      () => {
        const el = document.querySelector('#table-search-field');
        return el && el.getBoundingClientRect().width > 20;
      },
      { timeout: 10000 }
    );
    input = await page.$('#table-search-field');
  }
  return input;
}

async function measureWarmAndDetails(browser) {
  const { ctx, page, cdp } = await openFreshPage(browser);
  try {
    await page.goto(`${BASE_URL}/c/${CLUSTER}/namespaces`, {
      waitUntil: 'networkidle2',
      timeout: 45000,
    });
    await cdp.send('HeapProfiler.collectGarbage');
    await new Promise(r => setTimeout(r, 300));
    const baseMetrics = await cdp.send('Performance.getMetrics');
    const getMetric = (m, name) => m.metrics.find(x => x.name === name)?.value ?? 0;
    const baseHeapMiB = getMetric(baseMetrics, 'JSHeapUsedSize') / (1024 * 1024);

    await page.goto(`${BASE_URL}/c/${CLUSTER}/nrc/evaluations`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await waitForEvalListCount(page, TIER);
    await new Promise(r => setTimeout(r, 1500));

    await cdp.send('HeapProfiler.collectGarbage');
    await new Promise(r => setTimeout(r, 300));
    const afterLoadMetrics = await cdp.send('Performance.getMetrics');
    const afterHeapMiB = getMetric(afterLoadMetrics, 'JSHeapUsedSize') / (1024 * 1024);

    const searchTimes = [];
    const clearSearchTimes = [];
    const nextPageTimes = [];
    const sortTimes = [];

    const searchTarget = `kwok-node-${TIER - 1}`;
    for (let i = 0; i < 3; i++) {
      const input = await getTableSearchInput(page);
      const tS0 = performance.now();
      await input.click({ clickCount: 3 });
      await input.type(searchTarget, { delay: 5 });
      await page.waitForFunction(
        target => {
          const rows = document.querySelectorAll('tbody tr');
          return rows.length === 1 && rows[0].textContent?.includes(target);
        },
        { timeout: 15000 },
        searchTarget
      );
      searchTimes.push(performance.now() - tS0);

      const tC0 = performance.now();
      await input.focus();
      await page.keyboard.down('Control');
      await page.keyboard.press('a');
      await page.keyboard.up('Control');
      await page.keyboard.press('Backspace');
      await page.waitForFunction(() => document.querySelectorAll('tbody tr').length > 1, {
        timeout: 15000,
      });
      clearSearchTimes.push(performance.now() - tC0);

      const beforeFirst = await page.evaluate(
        () => document.querySelector('tbody tr')?.textContent || ''
      );
      const nextBtn =
        (await page.$('button[aria-label="Go to next page"]')) ||
        (await page.$('button[title="Go to next page"]'));
      if (nextBtn) {
        const tP0 = performance.now();
        await nextBtn.click();
        await page.waitForFunction(
          prev => (document.querySelector('tbody tr')?.textContent || '') !== prev,
          { timeout: 15000 },
          beforeFirst
        );
        nextPageTimes.push(performance.now() - tP0);
        const prevBtn =
          (await page.$('button[aria-label="Go to previous page"]')) ||
          (await page.$('button[title="Go to previous page"]'));
        if (prevBtn) await prevBtn.click();
        await new Promise(r => setTimeout(r, 200));
      }

      const readNameSortDirection = () =>
        page.evaluate(() => {
          const th = Array.from(document.querySelectorAll('thead th')).find(
            el =>
              (el.textContent || '').includes('Name') &&
              el.querySelector('.MuiTableSortLabel-root, button[aria-label*="Sort"]')
          );
          if (!th) return null;
          return th.getAttribute('aria-sort') || 'none';
        });

      let prevSort = await readNameSortDirection();
      if (!prevSort) {
        throw new Error('Could not find Name column sort control in Evaluations table');
      }
      if (prevSort === 'descending') {
        await page.evaluate(() => {
          const th = Array.from(document.querySelectorAll('thead th')).find(
            el =>
              (el.textContent || '').includes('Name') &&
              el.querySelector('.MuiTableSortLabel-root, button[aria-label*="Sort"]')
          );
          const btn = th?.querySelector('.MuiTableSortLabel-root, button[aria-label*="Sort"]');
          if (btn instanceof HTMLElement) btn.click();
        });
        await page.waitForFunction(
          () => {
            const th = Array.from(document.querySelectorAll('thead th')).find(
              el =>
                (el.textContent || '').includes('Name') &&
                el.querySelector('.MuiTableSortLabel-root, button[aria-label*="Sort"]')
            );
            return (th?.getAttribute('aria-sort') || 'none') !== 'descending';
          },
          { timeout: 15000 }
        );
        prevSort = await readNameSortDirection();
      }

      const expectedSort = prevSort === 'ascending' ? 'descending' : 'ascending';
      const tSort0 = performance.now();
      await page.evaluate(() => {
        const th = Array.from(document.querySelectorAll('thead th')).find(
          el =>
            (el.textContent || '').includes('Name') &&
            el.querySelector('.MuiTableSortLabel-root, button[aria-label*="Sort"]')
        );
        const btn = th?.querySelector('.MuiTableSortLabel-root, button[aria-label*="Sort"]');
        if (btn instanceof HTMLElement) btn.click();
      });
      await page.waitForFunction(
        targetDir => {
          const th = Array.from(document.querySelectorAll('thead th')).find(
            el =>
              (el.textContent || '').includes('Name') &&
              el.querySelector('.MuiTableSortLabel-root, button[aria-label*="Sort"]')
          );
          if (!th || th.getAttribute('aria-sort') !== targetDir) return false;
          const names = Array.from(document.querySelectorAll('tbody tr'))
            .map(r => r.querySelector('a')?.textContent?.trim() || '')
            .filter(Boolean);
          if (names.length < 2) return false;
          for (let k = 1; k < names.length; k++) {
            const cmp = names[k - 1].localeCompare(names[k], undefined, {
              numeric: true,
              sensitivity: 'base',
            });
            if (targetDir === 'ascending' && cmp > 0) return false;
            if (targetDir === 'descending' && cmp < 0) return false;
          }
          return true;
        },
        { timeout: 15000 },
        expectedSort
      );
      sortTimes.push(performance.now() - tSort0);
    }

    const detailNavTimes = [];
    const expandTimes = [];
    let detailDomNodes = 0;
    let detailVisitLinkOk = false;
    let detailTaintChipCapOk = false;

    for (let i = 0; i < 3; i++) {
      const tD0 = performance.now();
      await page.goto(`${BASE_URL}/c/${CLUSTER}/nrc/evaluations/kwok-node-0`, {
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });
      await page.waitForFunction(
        () => {
          const t = document.body.textContent || '';
          return t.includes('ux-scale-20') && t.includes('Rule Evaluations');
        },
        { timeout: 30000 }
      );
      detailNavTimes.push(performance.now() - tD0);

      if (i === 0) {
        const tEx0 = performance.now();
        await page.click('#rule-eval-ux-scale-20-header');
        await page.waitForFunction(
          () => (document.body.textContent || '').includes('Readiness Conditions Breakdown'),
          { timeout: 15000 }
        );
        expandTimes.push(performance.now() - tEx0);
        const dCheck = await page.evaluate(() => ({
          domNodes: document.querySelectorAll('*').length,
          hasVisitRule: Array.from(document.querySelectorAll('a')).some(a =>
            a.textContent?.includes('Visit rule')
          ),
          hasTaintOverflowCap: (document.body.textContent || '').includes('+15 more'),
        }));
        detailDomNodes = dCheck.domNodes;
        detailVisitLinkOk = dCheck.hasVisitRule;
        detailTaintChipCapOk = dCheck.hasTaintOverflowCap;
      }

      await page.goto(`${BASE_URL}/c/${CLUSTER}/nrc/evaluations`, {
        waitUntil: 'domcontentloaded',
        timeout: 60000,
      });
      await waitForEvalListCount(page, TIER);
    }

    await cdp.send('HeapProfiler.collectGarbage');
    await new Promise(r => setTimeout(r, 300));
    const postNavMetrics = await cdp.send('Performance.getMetrics');
    const postNavHeapMiB = getMetric(postNavMetrics, 'JSHeapUsedSize') / (1024 * 1024);

    const tNode0 = performance.now();
    await page.goto(`${BASE_URL}/c/${CLUSTER}/nodes/kwok-node-0`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    await page.waitForFunction(
      () => {
        const t = document.body.textContent || '';
        return t.includes('Node Readiness Lifecycle') && t.includes('Readiness Rules (20)');
      },
      { timeout: 30000 }
    );
    const nativeNodeMs = Math.round(performance.now() - tNode0);
    const nativeNodeOk = await page.evaluate(() => {
      const t = document.body.textContent || '';
      return t.includes('+15 more') && t.includes('View Full Evaluation');
    });

    return {
      baseHeapMiB: Number(baseHeapMiB.toFixed(1)),
      afterHeapMiB: Number(afterHeapMiB.toFixed(1)),
      heapDeltaMiB: Number((afterHeapMiB - baseHeapMiB).toFixed(1)),
      postNavHeapMiB: Number(postNavHeapMiB.toFixed(1)),
      postNavDeltaMiB: Number((postNavHeapMiB - baseHeapMiB).toFixed(1)),
      searchMs: stats(searchTimes),
      clearSearchMs: stats(clearSearchTimes),
      nextPageMs: nextPageTimes.length ? stats(nextPageTimes) : null,
      sortMs: sortTimes.length ? stats(sortTimes) : null,
      detailNavMs: stats(detailNavTimes),
      expandRule20Ms: expandTimes[0] ? Math.round(expandTimes[0]) : null,
      detailDomNodes,
      detailVisitLinkOk,
      detailTaintChipCapOk,
      nativeNodeMs,
      nativeNodeOk,
    };
  } finally {
    await ctx.close();
  }
}

async function measureWatchAndFleet(browser) {
  const { ctx, page, cdp } = await openFreshPage(browser);
  const harnessEnv = { ...process.env, CLUSTER_CONTEXT: CLUSTER };
  let singleNodeMutated = false;
  let fleetMutated = false;
  try {
    let wsFrames = 0;
    let wsBytes = 0;
    let wsConnects = 0;
    cdp.on('Network.webSocketCreated', () => {
      wsConnects += 1;
    });
    cdp.on('Network.webSocketFrameReceived', ev => {
      wsFrames += 1;
      wsBytes += ev.response?.payloadData?.length || 0;
    });

    await page.goto(`${BASE_URL}/c/${CLUSTER}/nrc/evaluations`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await waitForEvalListCount(page, TIER);
    await new Promise(r => setTimeout(r, 1500));

    const input = await getTableSearchInput(page);
    await input.click({ clickCount: 3 });
    await input.type('kwok-node-0', { delay: 5 });
    await page.waitForFunction(
      () =>
        document.querySelectorAll('tbody tr').length >= 1 &&
        (document.body.textContent || '').includes('NotAvailable'),
      { timeout: 15000 }
    );

    const tFlip0 = performance.now();
    singleNodeMutated = true;
    if (SEEDED_MODE) {
      await execFileAsync('node', [HARNESS, 'seed-nre-state', 'kwok-node-0', 'Available'], {
        env: harnessEnv,
      });
    } else {
      await execFileAsync('node', [HARNESS, 'flip-one', 'kwok-node-0', 'True'], {
        env: harnessEnv,
      });
    }
    await page.waitForFunction(
      () => {
        const rows = Array.from(document.querySelectorAll('tbody tr'));
        const row0 = rows.find(r => r.textContent?.includes('kwok-node-0'));
        return (
          row0 &&
          row0.textContent?.includes('Available') &&
          !row0.textContent?.includes('NotAvailable')
        );
      },
      { timeout: 30000 }
    );
    const singleNodePatchToRowUpdateMs = Math.round(performance.now() - tFlip0);

    if (SEEDED_MODE) {
      await execFileAsync('node', [HARNESS, 'seed-nre-state', 'kwok-node-0', 'NotAvailable'], {
        env: harnessEnv,
      });
    } else {
      await execFileAsync('node', [HARNESS, 'flip-one', 'kwok-node-0', 'False'], {
        env: harnessEnv,
      });
    }
    singleNodeMutated = false;
    await page.waitForFunction(
      () => {
        const rows = Array.from(document.querySelectorAll('tbody tr'));
        const row0 = rows.find(r => r.textContent?.includes('kwok-node-0'));
        return row0 && row0.textContent?.includes('NotAvailable');
      },
      { timeout: 30000 }
    );

    if (SEEDED_MODE) {
      return {
        mode: 'seeded-cluster-ui',
        wsConnects,
        singleNodePatchToRowUpdateMs,
      };
    }

    await input.focus();
    await page.keyboard.down('Control');
    await page.keyboard.press('a');
    await page.keyboard.up('Control');
    await page.keyboard.press('Backspace');
    await page.waitForFunction(() => document.querySelectorAll('tbody tr').length > 1, {
      timeout: 15000,
    });

    wsFrames = 0;
    wsBytes = 0;
    await new Promise(r => setTimeout(r, 10000));
    const idleFramesPerSec = Number((wsFrames / 10).toFixed(2));
    const idleBytesPerSec = Math.round(wsBytes / 10);

    await page.evaluate(() => {
      window.__scalePerf = {
        longTasks: [],
        maxRafGapMs: 0,
        lastRaf: performance.now(),
        running: true,
      };
      const po = new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
          window.__scalePerf.longTasks.push(Math.round(e.duration));
        }
      });
      po.observe({ entryTypes: ['longtask'] });
      function tick(now) {
        if (!window.__scalePerf.running) return;
        const gap = now - window.__scalePerf.lastRaf;
        if (gap > window.__scalePerf.maxRafGapMs) window.__scalePerf.maxRafGapMs = gap;
        window.__scalePerf.lastRaf = now;
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });

    wsFrames = 0;
    wsBytes = 0;
    const tFleet0 = performance.now();
    fleetMutated = true;
    const { stdout: patchOut } = await execFileAsync('node', [HARNESS, 'set-condition', 'True'], {
      env: harnessEnv,
      maxBuffer: 16 * 1024 * 1024,
    });
    const patchStats = JSON.parse(patchOut.trim().split(/\r?\n/).pop());

    let converged = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        await execFileAsync('node', [HARNESS, 'check-tier', String(TIER), 'Available'], {
          env: harnessEnv,
          maxBuffer: 32 * 1024 * 1024,
        });
        converged = true;
        break;
      } catch {
        await new Promise(r => setTimeout(r, 3000));
      }
    }
    await new Promise(r => setTimeout(r, 1500));
    const fleetElapsedSec = Number(((performance.now() - tFleet0) / 1000).toFixed(2));
    const activeFramesPerSec = Number((wsFrames / fleetElapsedSec).toFixed(2));
    const activeBytesPerSec = Math.round(wsBytes / fleetElapsedSec);

    const uiStateCheck = await page.evaluate(() => {
      window.__scalePerf.running = false;
      const rows = Array.from(document.querySelectorAll('tbody tr')).map(r => r.textContent || '');
      const notAvailVisible = rows.filter(t => t.includes('NotAvailable')).length;
      return {
        longTaskCount: window.__scalePerf.longTasks.length,
        maxLongTaskMs: window.__scalePerf.longTasks.length
          ? Math.max(...window.__scalePerf.longTasks)
          : 0,
        maxRafGapMs: Math.round(window.__scalePerf.maxRafGapMs),
        notAvailVisibleOnPage1: notAvailVisible,
      };
    });

    const { stdout: revOut } = await execFileAsync('node', [HARNESS, 'set-condition', 'False'], {
      env: harnessEnv,
      maxBuffer: 32 * 1024 * 1024,
    });
    const reversePatchStats = JSON.parse(revOut.trim().split(/\r?\n/).pop());
    let reverseConverged = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        await execFileAsync(
          'node',
          [HARNESS, 'check-tier', String(TIER), 'NotAvailable', '--live'],
          {
            env: harnessEnv,
            maxBuffer: 32 * 1024 * 1024,
          }
        );
        reverseConverged = true;
        fleetMutated = false;
        break;
      } catch {
        await new Promise(r => setTimeout(r, 3000));
      }
    }

    return {
      wsConnects,
      singleNodePatchToRowUpdateMs,
      idleFramesPerSec,
      idleBytesPerSec,
      patchStats,
      reversePatchStats,
      apiConvergedAvailable: converged,
      apiConvergedNotAvailable: reverseConverged,
      fleetElapsedSec,
      activeFramesPerSec,
      activeBytesPerSec,
      ...uiStateCheck,
    };
  } finally {
    try {
      if (fleetMutated) {
        await execFileAsync('node', [HARNESS, 'set-condition', 'False'], {
          env: harnessEnv,
          maxBuffer: 32 * 1024 * 1024,
        });
      } else if (singleNodeMutated) {
        const restoreArgs = SEEDED_MODE
          ? [HARNESS, 'seed-nre-state', 'kwok-node-0', 'NotAvailable']
          : [HARNESS, 'flip-one', 'kwok-node-0', 'False'];
        await execFileAsync('node', restoreArgs, { env: harnessEnv });
      }
    } catch (restoreErr) {
      process.exitCode = 1;
      console.error('Failed to restore readiness baseline:', restoreErr);
    } finally {
      await ctx.close();
    }
  }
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
  const harnessEnv = { ...process.env, CLUSTER_CONTEXT: CLUSTER };
  const tierCheckArgs = [
    HARNESS,
    'check-tier',
    String(TIER),
    'NotAvailable',
    ...(SEEDED_MODE ? [] : ['--live']),
  ];
  const { stdout: checkTierOut } = await execFileAsync('node', tierCheckArgs, {
    env: harnessEnv,
    maxBuffer: 32 * 1024 * 1024,
  });
  const { stdout: checkRulesOut } = await execFileAsync('node', [HARNESS, 'check-rules'], {
    env: harnessEnv,
    maxBuffer: 16 * 1024 * 1024,
  });
  const checkTier = JSON.parse(checkTierOut.trim().split(/\r?\n/).pop());
  const checkRules = JSON.parse(checkRulesOut);

  const cold = await measureCold(browser);
  const warm = await measureWarmAndDetails(browser);
  const live = await measureWatchAndFleet(browser);
  const report = {
    tier: TIER,
    totalNREsExpected: TOTAL_NRES_EXPECTED,
    checkTier,
    checkRules,
    cold,
    warm,
    live,
  };
  const outPath = process.env.OUT_JSON;
  if (outPath) {
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n');
  }
  console.log(JSON.stringify(report, null, 2));
  if (!SEEDED_MODE && (!live.apiConvergedAvailable || !live.apiConvergedNotAvailable)) {
    console.error(
      `Fleet convergence check failed (apiConvergedAvailable=${live.apiConvergedAvailable}, apiConvergedNotAvailable=${live.apiConvergedNotAvailable}).`
    );
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
