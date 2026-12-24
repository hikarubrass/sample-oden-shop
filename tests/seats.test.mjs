// 席と予約の計算の確かめ。 node --test
import assert from 'node:assert/strict';
import test from 'node:test';
import '../seats.js';

const { DAYS, SEATS, TAKEN, groups, choose, stateOf, otherDays, noSeat, lostSeat, names, check } = globalThis.Seats;
const plan = (people, day, time) => ({ people, day, time });

test('予約が入っている席は、決めた表と同じ', () => {
  const table = `
    月 3,4       1,2,6
    火 -         5
    水 1,2,3     2,5,8
    木 6,7       1,3,5,7
    金 1,2,4,5,7 1,2,3,4,5,6,7,8
    土 2,3,4,5,6,7,8 1,4,5,8`;
  const read = (text) => (text === '-' ? [] : text.split(',').map(Number));
  for (const line of table.trim().split('\n')) {
    const [day, early, late] = line.trim().split(/\s+/);
    assert.deepEqual(TAKEN[day], { early: read(early), late: read(late) }, day);
  }
  assert.deepEqual(Object.keys(TAKEN), DAYS);
});

// 1人・2人・3人で取れる組の数
const COUNTS = [
  ['月', 'early', [6, 4, 2]], ['月', 'late', [5, 3, 1]],
  ['火', 'early', [8, 7, 6]], ['火', 'late', [7, 5, 3]],
  ['水', 'early', [5, 4, 3]], ['水', 'late', [5, 2, 0]],
  ['木', 'early', [6, 4, 3]], ['木', 'late', [4, 0, 0]],
  ['金', 'early', [3, 0, 0]], ['金', 'late', [0, 0, 0]],
  ['土', 'early', [1, 0, 0]], ['土', 'late', [4, 2, 0]],
];
for (const [day, time, counts] of COUNTS) {
  counts.forEach((count, i) => {
    test(`並んで取れる組: ${day} ${time} ${i + 1}人は${count}組`, () => {
      assert.equal(groups(plan(i + 1, day, time)).length, count);
    });
  });
}

test('全部の組み合わせで、選ばれる席は人数分・続き番号・空いている席だけ', () => {
  for (const day of DAYS) {
    for (const time of ['early', 'late']) {
      for (const people of [1, 2, 3]) {
        for (const { number } of SEATS) {
          const now = plan(people, day, time);
          const chosen = choose(now, number);
          assert.equal(stateOf(now, number) === 'free', chosen.length > 0);
          if (!chosen.length) continue;
          assert.equal(chosen.length, people);
          assert.ok(chosen.includes(number));
          assert.ok(chosen.every((n, i) => n === chosen[0] + i && !TAKEN[day][time].includes(n)));
        }
      }
    }
  }
});

test('押した席を含む、いちばん小さい番号からの組を選ぶ。5番と6番は並ぶ', () => {
  assert.deepEqual(choose(plan(2, '火', 'early'), 6), [5, 6]);
  assert.deepEqual(choose(plan(2, '火', 'early'), 1), [1, 2]);
  assert.deepEqual(choose(plan(3, '火', 'early'), 8), [6, 7, 8]);
  assert.deepEqual(choose(plan(2, '水', 'late'), 4), [3, 4]);
});

test('予約あり・並べない・選べるを分ける', () => {
  const states = SEATS.map(({ number }) => stateOf(plan(2, '水', 'late'), number));
  assert.deepEqual(states, ['apart', 'taken', 'free', 'free', 'taken', 'free', 'free', 'taken']);
});

test('席がないときは、同じ時間で座れる曜日を出す', () => {
  assert.equal(noSeat(plan(1, '月', 'early')), null);
  assert.deepEqual(noSeat(plan(2, '木', 'late')), {
    title: 'この回は、2人で並べる席がありません。',
    text: '同じ時間なら、月・火・水・土に並べます。',
  });
  assert.equal(noSeat(plan(3, '土', 'early')).text, '同じ時間なら、月・火・水・木に並べます。');
  assert.deepEqual(noSeat(plan(1, '金', 'late')), {
    title: 'この回は満席です。',
    text: '同じ時間なら、月・火・水・木・土に空きがあります。',
  });
});

test('席がないときは、かならず代わりの曜日がある', () => {
  for (const day of DAYS) {
    for (const time of ['early', 'late']) {
      for (const people of [1, 2, 3]) {
        const now = plan(people, day, time);
        if (noSeat(now)) assert.ok(otherDays(now).length > 0);
      }
    }
  }
});

test('条件を変えて席が外れたときは、理由を伝える', () => {
  assert.equal(lostSeat(plan(1, '月', 'late'), 1), '選んだ席を外しました。1番は予約ありです。');
  assert.equal(lostSeat(plan(2, '水', 'late'), 1), '選んだ席を外しました。1番では2人並べません。');
  assert.equal(lostSeat(plan(2, '木', 'late'), 2), '選んだ席を外しました。');
  assert.equal(lostSeat(plan(1, '金', 'late'), 3), '選んだ席を外しました。');
});

test('席の名前をつなぐ', () => assert.equal(names([3, 4]), '3番・4番'));

test('入力のまちがい', () => {
  const good = { name: '見本 花子', mail: 'hanako@example.com', avoid: '' };
  assert.deepEqual(check(good), {});
  assert.deepEqual(Object.keys(check({ name: ' ', mail: '', avoid: '' })), ['name', 'mail']);
  assert.deepEqual(check({ ...good, name: 'あ'.repeat(50), avoid: '𠮷'.repeat(200) }), {});
  assert.equal(check({ ...good, name: 'あ'.repeat(51) }).name, 'お名前は50字までで入れてください。');
  assert.equal(check({ ...good, avoid: 'あ'.repeat(201) }).avoid, '200字までで書いてください。今は201字です。');
  for (const mail of ['hanako@', '@example.com', 'hanako', 'hanako@example', 'a b@example.com', 'a@b..com']) {
    assert.match(check({ ...good, mail }).mail, /形を確かめて/, mail);
  }
});
