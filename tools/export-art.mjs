// art/ の SVG を、サイトで使う images/ の WebP に書き出す。
//   node tools/export-art.mjs
// ぼかしと質感は、表示のたびに描くと重い。先に画像にして、ページでは不透明度だけを動かす。
import { readFileSync, writeFileSync } from 'node:fs';
import { openBrowser } from './browser.mjs';

const root = new URL('../', import.meta.url);
const read = (name) => readFileSync(new URL(`art/${name}.svg`, root), 'utf8');

// file: 元の絵  time: early は白い大根、late は茶色い大根  widths: 書き出す幅
// view: 絵の一部だけを書き出すときの範囲  keep: 残す範囲（ほかは透明）
const ART = [
  { out: 'pot-early', file: 'pot', time: 'early', widths: [1170, 1948] },
  { out: 'pot-late', file: 'pot', time: 'late', widths: [1170, 1948], keep: 'inset(0 0 0 50%)' },
  { out: 'daikon-night', file: 'daikon-night', widths: [900, 1600] },
  { out: 'ingredients', file: 'ingredients', widths: [900, 1520] },
  { out: 'room-early', file: 'room', time: 'early', widths: [812, 1560] },
  { out: 'room-pot-late', file: 'room', time: 'late', widths: [800], view: '130 220 404 210' },
  { out: 'daikon-early', file: 'daikon', time: 'early', widths: [200] },
  { out: 'daikon-late', file: 'daikon', time: 'late', widths: [200] },
  { out: 'dish-early', file: 'dish', time: 'early', widths: [168] },
  { out: 'dish-late', file: 'dish', time: 'late', widths: [168] },
  { out: 'hashi', file: 'hashi', widths: [40] },
  { out: 'karashi', file: 'karashi', widths: [200] },
  { out: 'yunomi', file: 'yunomi', widths: [200] },
  { out: 'grain-v', file: 'grain-v', widths: [240], quality: 55 },
  { out: 'grain-h', file: 'grain-h', widths: [900], quality: 55 },
];

const parts = read('parts').replace('<svg ', '<svg width="0" height="0" style="position:absolute" ');
const browser = await openBrowser();
const page = await browser.newPage();
await page.call('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });

for (const { out, file, time, widths, view, keep = 'none', quality = 84 } of ART) {
  let art = read(file);
  if (view) art = art.replace(/viewBox="[^"]*"/, `viewBox="${view}"`);
  const box = art.match(/viewBox="([^"]*)"/)?.[1].split(' ') ?? [0, 0, art.match(/width="(\d+)"/)[1], art.match(/height="(\d+)"/)[1]];
  const hide = { early: '.late', late: '.early' }[time];
  for (const width of widths) {
    const height = Math.round((width * box[3]) / box[2]);
    const html = `<!DOCTYPE html><style>body{margin:0}.art>svg{display:block;width:${width}px;height:${height}px;clip-path:${keep}}
      ${hide ? `${hide}{display:none}` : ''}</style>${parts}<div class="art">${art}</div>`;
    await page.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const { frameTree } = await page.call('Page.getFrameTree');
    await page.call('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
    await page.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))');
    const { data } = await page.call('Page.captureScreenshot', { format: 'webp', quality });
    const name = widths.length > 1 ? `${out}-${width}.webp` : `${out}.webp`;
    const image = Buffer.from(data, 'base64');
    writeFileSync(new URL(`images/${name}`, root), image);
    console.log(`${name}  ${width}×${height}  ${Math.round(image.length / 1024)}KB`);
  }
}
await browser.close();
