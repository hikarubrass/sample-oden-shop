// 公開する前の機械の確かめ。まちがいがあれば、場所を出して終わる。
//   node tools/check-site.mjs          確かめる
//   node tools/check-site.mjs --fix    404.html の中の CSS と JavaScript の印（sha256）を書き直してから確かめる
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const wrong = [];
const check = (ok, text) => {
  if (!ok) wrong.push(text);
};

// 404.html: 中に書いた CSS と JavaScript だけが動くよう、許可の印が中身と合っている
let missing = read('404.html');
for (const tag of ['style', 'script']) {
  const text = missing.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))[1];
  const mark = `${tag}-src 'sha256-${createHash('sha256').update(text).digest('base64')}'`;
  if (process.argv.includes('--fix')) {
    missing = missing.replace(new RegExp(`${tag}-src '[^']*'`), () => mark);
    writeFileSync(new URL('404.html', root), missing);
  }
  check(missing.includes(mark), `404.html: ${tag} の印が中身と合わない（--fix で直す）`);
}

const pages = { 'index.html': read('index.html'), '404.html': missing };
for (const [file, text] of Object.entries(pages)) {
  const ids = [...text.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  check(new Set(ids).size === ids.length, `${file}: 同じ id が2つある`);
  const linked = [...text.matchAll(/\s(?:for|aria-describedby|aria-labelledby)="([^"]+)"/g)].flatMap((m) => m[1].split(' '));
  const drawn = [...text.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);
  for (const id of [...linked, ...drawn]) check(ids.includes(id), `${file}: つながり先がない ${id}`);

  // リンクと画像: サイトの外を指さず、行き先がある
  const links = [...text.replace(/<link rel="canonical"[^>]*>/, '').matchAll(/\s(?:href|src)="([^"]*)"/g)].map((m) => m[1]);
  const sets = [...text.matchAll(/\ssrcset="([^"]*)"/g)].flatMap((m) => m[1].split(',').map((item) => item.trim().split(' ')[0]));
  for (const link of [...links, ...sets]) {
    if (link.startsWith('data:')) continue;
    if (link.startsWith('#')) check(ids.includes(link.slice(1)), `${file}: id がない ${link}`);
    else check(!/^([a-z]+:|\/)/i.test(link) && existsSync(new URL(link, root)), `${file}: ファイルがない ${link}`);
  }

  const levels = [...text.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
  check(levels[0] === 1 && levels.filter((n) => n === 1).length === 1, `${file}: h1 が1つではない`);
  check(levels.every((n, i) => !i || n <= levels[i - 1] + 1), `${file}: 見出しの段が飛んでいる`);
  check(text.includes('<meta name="robots" content="noindex">'), `${file}: noindex がない`);
  check(text.includes("default-src 'none'"), `${file}: 通信を止める決まりがない`);
  check(text.replace(/<[^>]+>/g, '').includes('制作サンプル・架空のお店です'), `${file}: 帯がない`);
  // 言葉の区切りは nb で囲む。wbr だと、読み上げる名前に空白が入る
  check(!text.includes('<wbr'), `${file}: wbr がある`);
}

// 共有されたときの表示: 公開している場所の完全な URL で書いてあり、画像がある
const SITE = 'https://hikarubrass.github.io/sample-oden-shop/';
const meta = (name) => pages['index.html'].match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)">`))?.[1] ?? '';
check(meta('og:url') === SITE && pages['index.html'].includes(`<link rel="canonical" href="${SITE}">`), '共有用の URL がちがう');
check(meta('og:image').startsWith(SITE) && existsSync(new URL(meta('og:image').slice(SITE.length), root)), '共有用の画像がない');
// リンクの点検は canonical を外して見るので、404 に入っていないことをここで見る
check(!/canonical/i.test(missing), '404.html: canonical がある');
check(meta('og:title') && meta('og:description') && meta('twitter:card') === 'summary_large_image', '共有用の題・説明・twitter:card のどれかがない');

// CSS と JavaScript で使う画像がある
for (const [, path] of read('style.css').matchAll(/url\("([^"]+)"\)/g)) check(existsSync(new URL(path, root)), `style.css: ファイルがない ${path}`);
for (const [, name] of read('page.js').matchAll(/image\('([^']+)'/g)) check(existsSync(new URL(`images/${name}.webp`, root)), `page.js: ファイルがない ${name}`);

// 会計の例: 品書きの値段を足した合計と合う
const index = pages['index.html'];
const prices = Object.fromEntries([...index.matchAll(/<dt>([^<]+)<\/dt>\s*<dd class="price">([\d,]+)円/g)].map((m) => [m[1], Number(m[2])]));
const slips = [...index.matchAll(/<div class="slip">\s*<p>([^<]+)<\/p>\s*<b>([\d,]+)/g)].map((m) => ({ text: m[1], total: Number(m[2].replace(',', '')) }));
const first = slips[0].text.split('・').reduce((sum, name) => sum + prices[name], 0);
check(Object.keys(prices).length === 10, '品書きが10品ではない');
check(slips[0].total === first, `会計の例1が合わない（足すと${first}円）`);
check(slips[1].total === first - prices['ほうじ茶'] + prices['瓶ビール（中瓶）'], '会計の例2が合わない');

if (wrong.length) {
  console.error(wrong.join('\n'));
  process.exit(1);
}
console.log('まちがいは見つかりませんでした');
