import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require(require.resolve('playwright', { paths: [process.env.NODE_PATH] }));
import fs from 'fs';
const ts = process.argv.slice(2).map(Number);
fs.mkdirSync('screenshots', { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 560, height: 870 }, deviceScaleFactor: 2 });
p.on('console', m => console.log('console:', m.text())); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file://' + process.cwd() + '/index.html?t=0' + (process.env.Q||''));
await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
for (const t of ts) { await p.evaluate(t => renderAt(t), t); await p.screenshot({ path: `screenshots/t${t.toFixed(1)}.png` }); console.log('shot', t); }
await b.close();
