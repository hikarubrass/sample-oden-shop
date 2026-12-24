// 画面の動き: 席を選ぶ図、予約の見本のフォーム、スマホの下のボタン、湯気
(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const { SEATS, TIMES, choose, stateOf, noSeat, lostSeat, names, check } = globalThis.Seats;

  /* ---- 席の図 ---- */

  // 図の座標（812×620）での、いすと皿の中心
  const PLAN = { width: 812, height: 620 };
  const CHAIRS = [[76, 64], [200, 64], [324, 64], [448, 64], [572, 64], [752, 200], [752, 324], [752, 448]];
  const DISHES = [[76, 162], [200, 162], [324, 162], [448, 162], [572, 162], [648, 206], [648, 324], [648, 448]];
  const STATE_NAMES = { free: '空いています', taken: '予約あり', apart: '並んで座れません', chosen: '選んだ席' };

  const pick = $('#pick');
  const book = $('#book');
  const form = $('#form');
  const say = $('#say');
  const parts = { guide: $('#guide'), none: $('#none'), reserve: $('#reserve'), done: $('#done') };

  const result = $('#result');
  const lost = $('#lost');
  const map = $('.map');

  let drawn = ''; // 図に出している条件
  let touched = false; // 人数・曜日・時間・席のどれかを動かした
  let pressed = 0; // 押した席の番号。0は、まだ選んでいない
  let finished = false; // 予約の見本を終えたところ

  const place = (element, [x, y]) => {
    element.style.left = `${(x / PLAN.width) * 100}%`;
    element.style.top = `${(y / PLAN.height) * 100}%`;
  };

  const image = (name, className) => {
    const element = new Image();
    element.src = `images/${name}.webp`;
    element.alt = '';
    element.className = className;
    return element;
  };

  const dishes = SEATS.map(({ number }) => {
    const dish = document.createElement('span');
    dish.className = number > 5 ? 'dish side' : 'dish';
    dish.hidden = true;
    dish.append(image('dish-early', 'plate'), image('dish-late', 'plate late'), image('hashi', 'hashi'));
    place(dish, DISHES[number - 1]);
    $('#dishes').append(dish);
    return dish;
  });

  const chairs = SEATS.map(({ number }) => {
    const chair = document.createElement('button');
    const label = document.createElement('b');
    const note = document.createElement('small');
    chair.type = 'button';
    label.textContent = number;
    note.textContent = '予約';
    chair.append(label, note);
    place(chair, CHAIRS[number - 1]);
    chair.addEventListener('click', () => {
      if (chair.getAttribute('aria-disabled') === 'true') return;
      pressed = number;
      touched = true;
      render();
    });
    $('#chairs').append(chair);
    return chair;
  });

  const readPlan = () => ({
    people: Number(pick.querySelector('[name="people"]:checked').value),
    day: pick.querySelector('[name="day"]:checked').value,
    time: pick.querySelector('[name="time"]:checked').value,
  });

  const show = (name) => {
    for (const [key, part] of Object.entries(parts)) part.hidden = key !== name;
  };

  // 低い画面では、図や説明が画面の下にかくれて、変わったことに気づけない。
  // かくれている間だけ、同じ知らせを画面の下に出す
  const goal = () => {
    if (!parts.reserve.hidden) return $('#reserve-title');
    if (!parts.none.hidden) return parts.none;
    return lost.hidden ? map : lost;
  };
  const isBelow = (element, margin = 0) => element.getBoundingClientRect().top > innerHeight - margin;
  // 知らせが、いすにかぶるか。縁の輪の分だけ広く見る
  const coversChair = () => {
    const box = result.getBoundingClientRect();
    return chairs.some((chair) => {
      const seat = chair.getBoundingClientRect();
      return seat.right + 8 > box.left && seat.left - 8 < box.right && seat.bottom + 8 > box.top && seat.top - 8 < box.bottom;
    });
  };
  const follow = () => {
    // 選ぶボタンに重ならないよう、時間のボタンまで見えてから出す
    const picked = pick.getBoundingClientRect().bottom < innerHeight - 88;
    // 予約へ進むボタンのほかは、同じ文（空きの知らせは図）が少しでも見えたら出さない
    const below = isBelow(goal(), parts.reserve.hidden ? 0 : 88) && (lost.hidden || isBelow(lost));
    result.hidden = !(touched && !finished && picked && below);
    if (!result.hidden) result.hidden = coversChair();
  };

  const planKey = ({ people, day, time }) => `${people} ${day} ${time}`;

  // 今の人数・曜日・時間と、押した席から、図と右の説明を作り直す
  function render() {
    const plan = readPlan();
    drawn = planKey(plan);
    // 条件が変わると、押した席が使えなくなることがある。毎回ここで確かめ直す
    const chosen = pressed ? choose(plan, pressed) : [];
    lost.textContent = pressed && !chosen.length ? lostSeat(plan, pressed) : '';
    lost.hidden = !lost.textContent;
    if (!chosen.length) pressed = 0;

    book.dataset.time = plan.time;
    book.classList.toggle('finished', finished);
    $('#pair-note').hidden = plan.people === 1;
    $('#link').setAttribute('d', chosen.length > 1 ? `M${chosen.map((n) => CHAIRS[n - 1].join(' ')).join('L')}` : '');

    SEATS.forEach(({ number }, i) => {
      const state = chosen.includes(number) ? 'chosen' : stateOf(plan, number);
      const usable = !finished && (state === 'free' || state === 'chosen');
      chairs[i].className = `seat ${state}`;
      // 終わったあとは選べないので、「空いています」とは伝えない
      const label = finished && state !== 'chosen' ? '' : `、${STATE_NAMES[state]}`;
      chairs[i].setAttribute('aria-label', `${number}番の席${label}`);
      chairs[i].setAttribute('aria-disabled', String(!usable));
      if (state === 'free' || state === 'chosen') chairs[i].setAttribute('aria-pressed', String(state === 'chosen'));
      else chairs[i].removeAttribute('aria-pressed');
      dishes[i].hidden = state !== 'chosen';
    });

    if (finished) {
      show('done');
      follow();
      return;
    }

    const none = noSeat(plan);
    if (none) {
      $('#none-title').textContent = none.title;
      $('#none-text').textContent = none.text;
      show('none');
      say.textContent = lost.textContent + none.title + none.text;
    } else if (chosen.length) {
      const title = `${plan.day}曜の${TIMES[plan.time].start}、${names(chosen)}で予約する`;
      $('#reserve-title').textContent = title;
      $('#reserve-seats').replaceChildren(...chosen.map((number) => {
        const item = document.createElement('li');
        const label = document.createElement('b');
        label.textContent = `${number}番`;
        item.append(label, SEATS[number - 1].text);
        return item;
      }));
      show('reserve');
      say.textContent = title;
    } else {
      show('guide');
      const free = SEATS.filter(({ number }) => stateOf(plan, number) === 'free').map(({ number }) => number);
      say.textContent = `${lost.textContent}空き ${names(free)}`;
    }

    result.textContent = lost.textContent || say.textContent;
    result.classList.toggle('go', chosen.length > 0);
    follow();
  }

  pick.addEventListener('change', () => {
    // 予約の見本を終えたあとに条件を変えたら、席を選ぶ所からやり直す
    if (finished) {
      finished = false;
      pressed = 0;
    }
    touched = true;
    render();
  });

  result.addEventListener('click', () => {
    const target = goal();
    if (target === $('#reserve-title')) {
      parts.reserve.scrollIntoView();
      target.focus({ preventScroll: true });
    } else {
      target.scrollIntoView({ block: 'end' });
    }
  });
  addEventListener('scroll', follow, { passive: true });
  addEventListener('resize', follow);

  /* ---- 予約の見本のフォーム（送らない・残さない） ---- */

  const fields = ['name', 'mail', 'avoid'];
  const input = (field) => form.elements[field];
  const readForm = () => Object.fromEntries(fields.map((field) => [field, input(field).value]));

  const hints = { name: 'name-example', mail: 'mail-example', avoid: 'avoid-note avoid-example' };

  const mark = (field, message) => {
    const error = $(`#${field}-error`);
    error.textContent = message ?? '';
    error.hidden = !message;
    input(field).setAttribute('aria-invalid', String(Boolean(message)));
    input(field).setAttribute('aria-describedby', message ? `${field}-error ${hints[field]}` : hints[field]);
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const wrong = check(readForm());
    for (const field of fields) mark(field, wrong[field]);
    const first = fields.find((field) => wrong[field]);
    if (first) {
      input(first).focus();
      return;
    }

    const plan = readPlan();
    $('#sum-people').textContent = `${plan.people}人`;
    $('#sum-time').textContent = `${plan.day}曜　${TIMES[plan.time].range}`;
    $('#sum-seats').textContent = names(choose(plan, pressed));
    const avoid = input('avoid').value.trim();
    $('#sum-avoid').textContent = avoid || 'なし';
    $('#done-text').hidden = Boolean(avoid);
    $('#done-text-avoid').hidden = !avoid;
    finished = true;
    say.textContent = '';
    render();
    $('#done-title').focus();
  });

  // 直した欄は、正しくなったらすぐに知らせを消す
  form.addEventListener('input', ({ target }) => {
    if (target.getAttribute('aria-invalid') === 'true') mark(target.name, check(readForm())[target.name]);
  });

  $('#fill').addEventListener('click', () => {
    input('name').value = '見本 花子';
    input('mail').value = 'hanako@example.com';
    input('avoid').value = '牛すじ';
    for (const field of fields) mark(field);
  });

  $('#again').addEventListener('click', () => {
    finished = false;
    pressed = 0;
    render();
    chairs.find((chair) => chair.getAttribute('aria-disabled') === 'false').focus();
  });

  $('#no-script').hidden = true;
  pick.hidden = false;
  book.hidden = false;
  render();
  say.textContent = '';

  // 別のページから戻ると、ブラウザが前に選んだ条件を、この後で戻すことがある。
  // 戻したことを知らせるイベントはなく、pageshow は絵を読み終えるまで来ない。
  // そこで、読み終えるまでは1コマごとに条件を見て、変わっていたら図を合わせる
  const sync = () => {
    if (planKey(readPlan()) === drawn) return;
    render();
    if (!touched) say.textContent = '';
  };
  const watchPlan = () => {
    sync();
    if (document.readyState !== 'complete') requestAnimationFrame(watchPlan);
  };
  watchPlan();
  addEventListener('pageshow', sync);

  /* ---- スマホの下のボタンと、湯気 ---- */

  // 同じボタンのある所か、席を選ぶ所が見えている間は、下のボタンを出さない
  const inView = new Set();
  const watchButtons = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) inView.add(target);
      else inView.delete(target);
    }
    document.body.classList.toggle('show-stick', inView.size === 0);
  });
  for (const element of document.querySelectorAll('.hero, #seats, #place .btn')) watchButtons.observe(element);

  // 見えていない湯気は止める
  const watchSteam = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) target.classList.toggle('rest', !isIntersecting);
  });
  for (const element of document.querySelectorAll('.steam')) watchSteam.observe(element);
})();
