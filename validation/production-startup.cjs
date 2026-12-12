const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { chromium, request } = require('playwright');

const url = 'https://www.sabaii.app/app/';
const slow = {offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 94_000};
const viewport = {width: 390, height: 844};
const attempts = 5;

function observeStartup() {
  const metrics = window.sabaiiStartup = {fcp: null, lcp: null, ready: null};
  const observe = (type, fn) => new PerformanceObserver(list => list.getEntries().forEach(fn)).observe({type, buffered: true});
  observe('paint', entry => { if (entry.name === 'first-contentful-paint') metrics.fcp = entry.startTime; });
  observe('largest-contentful-paint', entry => { metrics.lcp = entry.startTime; });
  const detect = () => {
    const action = document.querySelector('#login #acc-google');
    const cover = document.getElementById('boot');
    if (action?.getClientRects().length && !document.documentElement.classList.contains('booting') &&
        (!cover || cover.classList.contains('out'))) {
      metrics.ready = performance.now();
    } else requestAnimationFrame(detect);
  };
  requestAnimationFrame(detect);
}

function checkHeaders(headers) {
  const csp = headers['content-security-policy'] || '';
  return {
    hsts: /max-age=\d+/.test(headers['strict-transport-security'] || ''),
    csp: /(?:^|;)\s*frame-ancestors 'none'(?:\s*;|\s*$)/.test(csp),
    frameDeny: headers['x-frame-options']?.toUpperCase() === 'DENY',
    nosniff: headers['x-content-type-options']?.toLowerCase() === 'nosniff'
  };
}

async function collect(page, response) {
  assert.ok(response?.ok(), 'Expected a successful app document response');
  assert.ok(['www.sabaii.app', 'sabaii.app'].includes(new URL(response.url()).hostname), 'Unexpected response origin');
  await page.locator('#login #acc-google').waitFor({state: 'visible', timeout: 30_000});
  await page.waitForFunction(() => {
    const p = window.sabaiiStartup;
    return p && p.ready !== null && p.fcp !== null && p.lcp !== null;
  });
  // The early LCP candidate can be replaced by the sign-in screen after boot.
  await page.evaluate(async () => { await document.fonts.ready; });
  const sample = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      ...window.sabaiiStartup,
      version: typeof window.SABAII_VERSION === 'string' ? window.SABAII_VERSION : null,
      ttfb: nav.responseStart,
      documentBytes: nav.transferSize,
      resources: performance.getEntriesByType('resource').length,
      serviceWorker: nav.workerStart > 0
    };
  });
  return {...sample, headers: checkHeaders(await response.allHeaders())};
}

async function pair(browser, mode) {
  const context = await browser.newContext({viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2});
  try {
    await context.addInitScript(observeStartup);
    const page = await context.newPage();
    if (mode === 'slow') {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', slow);
      await cdp.send('Emulation.setCPUThrottlingRate', {rate: 4});
    }
    const cold = await collect(page, await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 45_000}));
    // This signed-out entry does not install the PWA's service worker.
    const warm = await collect(page, await page.reload({waitUntil: 'domcontentloaded', timeout: 45_000}));
    return {mode, cold, warm};
  } finally {
    await context.close();
  }
}

function summarize(samples) {
  const metrics = ['fcp', 'lcp', 'ready', 'ttfb', 'documentBytes'];
  return Object.fromEntries(metrics.map(k => {
    const sorted = samples.map(s => s[k]).sort((a, b) => a - b);
    return [k, Math.round(sorted[Math.floor(sorted.length / 2)])];
  }));
}

async function verifyBoot() {
  const client = await request.newContext();
  try {
    const response = await client.get(new URL('src/boot.js', url).href, {
      headers: {'cache-control': 'no-cache'},
      timeout: 15_000
    });
    assert.ok(response.ok(), 'Could not read the live boot script');
    const hash = bytes => createHash('sha256').update(bytes).digest('hex');
    const live = hash(await response.body());
    assert.equal(live, hash(fs.readFileSync('src/boot.js')), 'Live boot script differs from the release');
    console.log('BOOT_MATCH ' + live);
  } finally {
    await client.dispose();
  }
}

async function main() {
  const browser = await chromium.launch();
  const pairs = [];
  try {
    for (let run = 1; run <= attempts; run++) {
      for (const mode of ['normal', 'slow']) {
        const row = {run, ...await pair(browser, mode)};
        pairs.push(row);
        console.log('STARTUP_SAMPLE ' + JSON.stringify(row));
      }
    }
  } finally {
    await browser.close();
  }
  const rows = [];
  for (const mode of ['normal', 'slow']) {
    for (const state of ['cold', 'warm']) {
      const entries = pairs.filter(p => p.mode === mode).map(p => p[state]);
      rows.push({mode, state, runs: entries.length, ...summarize(entries), worker: entries.filter(x => x.serviceWorker).length});
    }
  }
  const live = pairs[0].cold;
  console.log('STARTUP_SUMMARY ' + JSON.stringify({version: live.version, headers: live.headers, rows}));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const table = ['| Network | Cache | Runs | FCP ms | LCP ms | Sign-in ready ms | TTFB ms | Document transfer bytes | SW responses |',
      '|---|---|---:|---:|---:|---:|---:|---:|---:|',
      ...rows.map(r => `| ${r.mode} | ${r.state} | ${r.runs} | ${r.fcp} | ${r.lcp} | ${r.ready} | ${r.ttfb} | ${r.documentBytes} | ${r.worker}/${r.runs} |`)];
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      '## SABAii public app startup', '', 'App version: ' + live.version, '',
      'Signed-out Chromium at 390 × 844. Slow profile: 150 ms latency, 1.6 Mb/s down, 0.752 Mb/s up, 4× CPU slowdown.',
      'All values are medians. Warm reloads reuse their cold context. The readiness marker requires the sign-in action and the splash to stop blocking it. Metrics reflect this CI runner and route.', '',
      ...table, '', 'Live headers: ' + Object.entries(live.headers).map(([name, ok]) => name + '=' + ok).join(', '), ''
    ].join('\n'));
  }
  await verifyBoot();
  assert.ok(pairs.every(p => Object.values(p.cold.headers).every(Boolean)), 'A required live security header is missing');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
