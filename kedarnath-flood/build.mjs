import { build } from 'esbuild';
import fs from 'fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false });
const js = r.outputFiles[0].text.replace(/<\/script>/g, '<\\/script>');
const font = (p) => fs.readFileSync(p).toString('base64');
const dev = font('node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-600-normal.woff2');
const osw = font('node_modules/@fontsource/oswald/files/oswald-latin-600-normal.woff2');
const html = `<!DOCTYPE html>
<html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kedarnath 2013 — Mandir kaise bacha? (three.js)</title>
<style>
@font-face{font-family:'Osw';font-weight:600;src:url(data:font/woff2;base64,${osw}) format('woff2');}
@font-face{font-family:'Dev';font-weight:600;src:url(data:font/woff2;base64,${dev}) format('woff2');}
html,body{margin:0;height:100%;background:#000;overflow:hidden}
#wrap{position:relative;height:100vh;aspect-ratio:9/14;max-width:100vw;margin:0 auto;background:#000}
#stage,#stage canvas{position:absolute;inset:0;width:100%!important;height:100%!important;display:block}
#title{position:absolute;left:0;right:0;top:3.2%;text-align:center;color:#fff;font-family:'Osw','Oswald','Arial Narrow',Impact,sans-serif;text-transform:uppercase;white-space:nowrap;text-shadow:0 2px 10px rgba(0,0,0,.35);pointer-events:none}
#title b{font-weight:600;font-size:3.5vh;letter-spacing:.02em;border-bottom:.35vh solid #e8742a;padding-bottom:.4vh}
#title span{font-size:2.0vh;opacity:.9;margin-left:.8vh;letter-spacing:.03em}
#cap{position:absolute;left:50%;bottom:21.5%;transform:translateX(-50%);background:rgba(18,18,18,.82);color:#fff;font-family:'Dev','Noto Sans Devanagari',sans-serif;font-weight:600;font-size:2.4vh;padding:.5vh 1.2vh;border-radius:.8vh;white-space:nowrap;pointer-events:none}
</style></head><body>
<div id="wrap"><div id="stage"></div>
<div id="title"><b>Kedarnath 2013</b><span>• Mandir kaise bacha?</span></div>
<div id="cap"></div></div>
<script>${js}</script>
</body></html>`;
fs.writeFileSync('index.html', html);
console.log('index.html', (html.length / 1024) | 0, 'KB');
