// 画面を出さない Chrome を動かす小さな道具。追加の部品は使わない（Node.js 22 以上）。
// ブラウザの場所がちがうときは、環境変数 BROWSER に入れる。
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PLACES = [
  process.env.BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];

export async function openBrowser(flags = []) {
  const path = PLACES.find((place) => place && existsSync(place));
  if (!path) throw new Error('Chrome が見つかりません。環境変数 BROWSER に場所を入れてください');
  const profile = mkdtempSync(join(tmpdir(), 'oden-'));
  const child = spawn(path, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--hide-scrollbars',
    ...flags,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const address = await new Promise((resolve, reject) => {
    let text = '';
    child.stderr.on('data', (data) => {
      text += data;
      const found = text.match(/ws:\/\/\S+/);
      if (found) resolve(found[0]);
    });
    child.on('exit', () => reject(new Error(`ブラウザが開きません\n${text}`)));
  });

  const socket = new WebSocket(address);
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
  const waiting = new Map();
  const listeners = new Set();
  let count = 0;
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) {
      for (const listener of listeners) listener(message);
      return;
    }
    const { resolve, reject } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++count;
      waiting.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });

  return {
    async newPage() {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const call = (method, params) => send(method, params, sessionId);
      await call('Page.enable');
      await call('Runtime.enable');
      const next = (name) =>
        new Promise((resolve) => {
          const listener = (message) => {
            if (message.sessionId !== sessionId || message.method !== name) return;
            listeners.delete(listener);
            resolve(message.params);
          };
          listeners.add(listener);
        });
      return {
        call,
        next,
        on(name, action) {
          listeners.add((message) => {
            if (message.sessionId === sessionId && message.method === name) action(message.params);
          });
        },
        async go(url) {
          const loaded = next('Page.loadEventFired');
          await call('Page.navigate', { url });
          await loaded;
        },
        async run(code) {
          const { result, exceptionDetails } = await call('Runtime.evaluate', {
            expression: code,
            awaitPromise: true,
            returnByValue: true,
          });
          if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
          return result.value;
        },
        close: () => send('Target.closeTarget', { targetId }),
      };
    },
    async close() {
      const ended = new Promise((resolve) => child.once('exit', resolve));
      await send('Browser.close').catch(() => {});
      await ended;
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
}
