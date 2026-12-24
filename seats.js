// 席と予約の計算。画面には触らない（画面は page.js）。
// index.html を直接開いても動くよう、モジュールにせず Seats という1つの入れ物にまとめる。
(() => {
  'use strict';

  const DAYS = ['月', '火', '水', '木', '金', '土'];

  const TIMES = {
    early: { start: '17:30', range: '17:30〜19:30' },
    late: { start: '19:45', range: '19:45〜21:45' },
  };

  // 5番と6番は角をはさんでとなり。番号が続いていれば、いつも並んで座れる
  const SEATS = [
    { number: 1, text: 'いちばん奥。片側が壁なので、1人でも落ち着きます。' },
    { number: 2, text: '大根の前。取り分けるところが見えます。' },
    { number: 3, text: '鍋の真ん中。湯気がいちばん近い席です。' },
    { number: 4, text: '玉子とこんにゃくの前。次に何を頼むか迷います。' },
    { number: 5, text: '角の手前。6番の人と、ななめに向き合えます。' },
    { number: 6, text: '角の先。2人で話すなら、5番と並びで。' },
    { number: 7, text: 'お茶をいれる台の前。鍋から少し離れて、すずしめです。' },
    { number: 8, text: '入口のそば。上着をかける所がすぐ横です。' },
  ];

  // 予約が入っている席（見本）
  const TAKEN = {
    月: { early: [3, 4], late: [1, 2, 6] },
    火: { early: [], late: [5] },
    水: { early: [1, 2, 3], late: [2, 5, 8] },
    木: { early: [6, 7], late: [1, 3, 5, 7] },
    金: { early: [1, 2, 4, 5, 7], late: [1, 2, 3, 4, 5, 6, 7, 8] },
    土: { early: [2, 3, 4, 5, 6, 7, 8], late: [1, 4, 5, 8] },
  };

  // 並んで取れる席の組。番号の小さい順
  function groups({ people, day, time }) {
    const taken = TAKEN[day][time];
    return SEATS.slice(0, SEATS.length - people + 1)
      .map(({ number }) => Array.from({ length: people }, (_, i) => number + i))
      .filter((group) => group.every((number) => !taken.includes(number)));
  }

  // 押した席を含む組のうち、いちばん小さい番号から始まるもの。なければ空
  function choose(plan, number) {
    return groups(plan).find((group) => group.includes(number)) ?? [];
  }

  // free: 選べる  taken: 予約あり  apart: 空いているが、人数分は並べない
  function stateOf(plan, number) {
    if (TAKEN[plan.day][plan.time].includes(number)) return 'taken';
    return choose(plan, number).length ? 'free' : 'apart';
  }

  // 同じ時間で、同じ人数が座れるほかの曜日
  function otherDays(plan) {
    return DAYS.filter((day) => day !== plan.day && groups({ ...plan, day }).length > 0);
  }

  // 選べる席がないときの知らせ。選べるなら null
  function noSeat(plan) {
    if (groups(plan).length) return null;
    const days = otherDays(plan).join('・');
    const full = TAKEN[plan.day][plan.time].length === SEATS.length;
    return full
      ? { title: 'この回は満席です。', text: `同じ時間なら、${days}に空きがあります。` }
      : { title: `この回は、${plan.people}人で並べる席がありません。`, text: `同じ時間なら、${days}に並べます。` };
  }

  // 条件を変えて、押してあった席が使えなくなったときの知らせ
  function lostSeat(plan, number) {
    const start = '選んだ席を外しました。';
    if (noSeat(plan)) return start; // 続きは noSeat の文が伝える
    return stateOf(plan, number) === 'taken'
      ? `${start}${number}番は予約ありです。`
      : `${start}${number}番では${plan.people}人並べません。`;
  }

  const names = (numbers) => numbers.map((number) => `${number}番`).join('・');

  // 予約の見本の入力を確かめる。まちがいのある欄だけを返す
  function check({ name, mail, avoid }) {
    const wrong = {};
    const length = (text) => [...text].length;
    if (!name.trim()) wrong.name = 'お名前を入れてください。例）見本 花子';
    else if (length(name.trim()) > 50) wrong.name = 'お名前は50字までで入れてください。';
    if (!mail.trim()) wrong.mail = 'メールアドレスを入れてください。例）hanako@example.com';
    else if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(mail.trim())) {
      wrong.mail = 'メールアドレスの形を確かめてください。例）hanako@example.com';
    }
    if (length(avoid.trim()) > 200) wrong.avoid = `200字までで書いてください。今は${length(avoid.trim())}字です。`;
    return wrong;
  }

  globalThis.Seats = { DAYS, TIMES, SEATS, TAKEN, groups, choose, stateOf, otherDays, noSeat, lostSeat, names, check };
})();
