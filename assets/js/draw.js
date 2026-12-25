/* Kelora Studio: the two free readings. Everything happens in this browser: no storage, no requests except the card pictures. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const data = JSON.parse($('data').textContent);
  const card = new Map(data.cards.map((c) => [c.n, c]));
  const LEN = document.body.classList.contains('rose');
  const DIR = LEN ? '/assets/cards/rose-road/' : '/assets/cards/dusk-to-dawn/';
  const NAME = LEN ? 'lenormand' : 'tarot';
  const file = (n) => DIR + (LEN ? n + '-' : '') + card.get(n).id + '.webp';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const table = $('table'), draw = $('draw'), save = $('save'), copy = $('copy'), say = $('say'), shot = $('shot');
  const after = [...document.querySelectorAll('[data-after]')];
  const wait = (ms) => new Promise((r) => setTimeout(r, calm.matches ? 0 : ms));
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  /* The address may carry a shared spread. It is read once and then taken out of the bar, so the visit counter never sees it.
     history.state keeps the spread for "back" and "reload" in this tab only. */
  const shared = new URLSearchParams(location.search).get('c');
  const past = history.state || {};
  const counted = new Set(past.counted || []);
  let now = null, busy = false;
  const keep = (more) => { try { history.replaceState({ ...history.state, counted: [...counted], ...more }, '', location.pathname + location.hash); } catch (e) { /* Safari allows 100 of these in 30 seconds */ } };
  keep();

  function count(what) {                       // once per visit, not once per tap
    if (counted.has(what)) return;
    counted.add(what);
    keep();
    const send = (tries) => {
      if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: what, title: what, event: true });
      else if (tries) setTimeout(send, 700, tries - 1);
    };
    send(12);
  }

  const random = (n) => {                      // even odds, without the modulo lean
    const top = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1);
    do crypto.getRandomValues(a); while (a[0] >= top);
    return a[0] % n;
  };

  const loaded = new Map();
  let again = 0;
  async function fetchPicture(src) {                      // 9 seconds at most: a picture stuck halfway must not freeze the button
    const im = new Image(240, LEN ? 360 : 411);
    im.decoding = 'sync';
    im.src = src;
    let clock;
    try {
      await Promise.race([im.decode(), new Promise((r, no) => { clock = setTimeout(no, 9000); })]);
    } catch (e) { im.removeAttribute('src'); throw e || new Error('late'); } finally { clearTimeout(clock); }
    return im;
  }
  function load(src) {
    if (!loaded.has(src)) {                               // on a weak signal, once more, and as a new request: the same address would join the stuck one
      const more = () => fetchPicture(`${src}?${again += 1}`);
      const p = (again ? more() : fetchPicture(src)).catch(() => new Promise((r) => setTimeout(r, 600)).then(more));
      p.catch(() => loaded.delete(src));
      loaded.set(src, p);
    }
    return loaded.get(src);
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const lede = (text) => $('lede').replaceChildren(...text.match(/[^.]+\./g).map((s) => s.trim()).flatMap((s, i) => [i ? ' ' : '', el('span', '', s)]));   // breaks between sentences
  const move = (e, frames, o) => (calm.matches ? Promise.resolve() : e.animate(frames, o).finished.catch(() => {}));

  async function flip(host, face, alt, ms) {              // face is the picture already loaded, so a card can’t turn over blank
    const base = host.style.transform || '', far = 'perspective(900px) ';
    await move(host, [{ transform: far + base }, { transform: far + base + ' translateY(-8px) rotateY(90deg)' }], { duration: ms * .45, easing: 'ease-in', fill: 'forwards' });
    face.alt = alt;
    host.replaceChildren(face);
    if (!calm.matches) {
      const back = host.animate([{ transform: far + base + ' translateY(-8px) rotateY(-90deg)' }, { transform: far + base }], { duration: ms * .55, easing: 'ease-out' });
      host.getAnimations().forEach((a) => { if (a !== back) a.cancel(); });
      await back.finished.catch(() => {});
    }
  }

  function showAfter(on) { after.forEach((e) => { e.hidden = !on; }); }
  function setBusy(on) {
    busy = on;
    draw.setAttribute('aria-busy', on);
  }

  /* ================= Rose Road: the road closes by itself ================= */
  const tiltOf = [[-4, 5], [2, -5], [-2.5, 7]];          // how the loose cards lie before they join: degrees, pixels
  let w = 0, first = null;
  const slots = () => [...table.querySelectorAll('.slot')];
  const size = () => (document.querySelector('[name=size]:checked').value === '9' ? 9 : 3);

  function measure() {                                    // whole device pixels: a third of a pixel is what leaves a hairline
    const dpr = window.devicePixelRatio || 1, wide = table.clientWidth;
    const most = table.classList.contains('nine') ? Math.min(172, (wide - 28) / 3, Math.max(96, (innerHeight - 170) / 4.5)) : Math.min(240, (wide - 28) / 3, Math.max(110, innerHeight * .41));
    let px = Math.floor(most * dpr);
    if ((Math.round(wide * dpr) - px) % 2) px -= 1;       // three cards, centered: the first one starts on a whole pixel too
    w = px / dpr;
    table.style.setProperty('--w', w + 'px');
    if (table.querySelector('.apart')) spread();
  }
  function spread() {                                     // loose cards: smaller, tilted, with air between them
    const wide = table.clientWidth, s = wide < 600 ? .84 : .93;
    const out = Math.min(w * .22, wide / 2 - 9 - (w * s) / 2 - w);
    table.querySelectorAll('.row').forEach((r, k) => {
      if (!r.classList.contains('apart')) return;
      r.querySelectorAll('.slot').forEach((b, i) => {
        const [g, y] = tiltOf[(i + k) % 3];
        b.style.transform = `translate(${((i - 1) * out).toFixed(1)}px, ${y}px) rotate(${g}deg) scale(${s})`;
      });
    });
  }
  function lay(n) {                                       // n face-down cards
    first = null;
    lede(n === 9 ? 'Draw nine cards. Their pictures join into three roads.' : 'Draw three cards. Their pictures join into one road.');
    table.classList.toggle('nine', n === 9);
    table.replaceChildren(...Array.from({ length: n / 3 }, (_, k) => {
      const row = el('div', 'row apart'), three = el('div', 'cards3');
      for (let i = 0; i < 3; i++) {
        const b = el('button', 'slot'), im = new Image(240, 360);
        b.type = 'button';
        b.setAttribute('aria-label', `Card ${k * 3 + i + 1} of ${n}, face down. Draw`);
        im.decoding = 'sync';                             // the card and its picture always arrive in the same frame
        im.src = DIR + 'back.webp';
        im.alt = '';
        b.append(im);
        three.append(b);
      }
      row.append(el('div', 'land'), three);
      return row;
    }));
    measure();
  }
  function label() {
    slots().forEach((b, i) => {
      b.setAttribute('aria-label', `${place(i)}: ${card.get(now[i]).n} ${card.get(now[i]).name}. ${b.classList.contains('picked') ? 'Picked up, choose the card to swap it with' : 'Pick up to swap'}`);
      b.setAttribute('aria-pressed', b.classList.contains('picked'));
    });
  }
  const place = (i) => {
    const side = ['Left', 'Middle', 'Right'][i % 3];
    return now.length === 3 ? side : `${['Top', 'Middle', 'Bottom'][Math.floor(i / 3)]} row, ${side.toLowerCase()}`;
  };
  function shine(row, ms) {                               // sunlight crosses the whole picture, so it reads as one
    if (calm.matches) return Promise.resolve();
    const g = el('div', 'shine');
    row.append(g);
    return g.animate([{ transform: 'translateX(-100%)' }, { transform: `translateX(${row.clientWidth}px)` }],
      { duration: ms, easing: 'cubic-bezier(.4,0,.5,1)' }).finished.catch(() => {}).then(() => g.remove());
  }
  async function join(row) {                              // the second the whole page is about: line up, hold, and close
    const bs = [...row.querySelectorAll('.slot')], land = row.querySelector('.land');
    const from = bs.map((b) => b.style.transform);
    row.classList.remove('apart');
    land.style.visibility = 'hidden';
    bs.forEach((b) => { b.style.transform = ''; });
    await Promise.all(bs.map((b, i) => {
      const near = `translate(${(i - 1) * w * .09}px, 0) rotate(0deg) scale(1)`, lifted = '0 14px 26px -8px rgba(80,40,30,.4)';
      return move(b, [
        { transform: from[i], boxShadow: '0 10px 22px -8px rgba(80,40,30,.45)', easing: 'cubic-bezier(.4,0,.2,1)' },
        { transform: near, boxShadow: lifted, offset: .42 },
        { transform: near, boxShadow: lifted, offset: .78, easing: 'cubic-bezier(.7,0,.9,.5)' },
        { transform: 'none', boxShadow: '0 0 0 0 rgba(80,40,30,0)' }], { duration: 1250 });
    }));
    land.style.visibility = '';
    const edge = Math.max(0, (row.clientWidth - 3 * w) / 2);
    move(land, [{ clipPath: `inset(0 ${edge}px)` }, { clipPath: 'inset(0 0px)' }], { duration: 700, easing: 'cubic-bezier(.2,.6,.2,1)' });
    move(row, [{ transform: 'none' }, { transform: 'scale(1.028)' }, { transform: 'none' }], { duration: 340, easing: 'ease-out' });
    await shine(row, 900);
  }
  async function dealLenormand(list, quick) {
    if (now || table.querySelectorAll('.slot').length !== list.length) { lay(list.length); if (now && !quick) await wait(220); }
    now = null;
    showAfter(false);
    shot.hidden = true;
    table.classList.add('waiting');
    let faces;
    try { [, ...faces] = await Promise.all([DIR + 'land.webp', ...list.map(file)].map(load)); } finally { table.classList.remove('waiting'); }
    now = list;
    const bs = slots(), step = list.length === 9 ? 95 : 330;
    await Promise.all(bs.map((b, i) => wait(i * step).then(() => flip(b, faces[i], '', list.length === 9 ? 420 : 520))));
    await wait(260);
    await Promise.all([...table.querySelectorAll('.row')].map((r, k) => wait(k * 240).then(() => join(r))));
    label();
    readLenormand();
    say.textContent = `You drew ${list.map((n) => card.get(n).name).join(', ')}. The road runs through all ${list.length} cards.`;
  }
  function readLenormand() {
    const out = [], nine = now.length === 9, word = (n) => card.get(n).keys.split(',')[0];
    $('ask').textContent = card.get(now[nine ? 4 : 1]).ask;
    $('who').textContent = nine ? 'The card in the center asks' : 'The card in the middle asks';
    $('how').textContent = nine ? 'Start with the card in the center. Then read each row from left to right, and each column from top to bottom.'
      : `Lenormand cards are read together. Start with the one in the middle, then let the ones at the sides add to it.`;
    const row = nine ? now.slice(3, 6) : now;
    $('sum').textContent = `${row.map((n) => card.get(n).name).join(' + ')}: ${row.map(word).join(' + ')}`;
    now.forEach((n, i) => {
      const c = card.get(n), li = el('li');
      if (nine && i % 3 === 0) out.push(el('li', 'rowname', `${['Top', 'Middle', 'Bottom'][i / 3]} row: ${now.slice(i, i + 3).map(word).join(' + ')}`));
      const im = new Image(240, 360);
      im.src = file(n);
      im.alt = '';
      li.append(im, ...(nine ? (i === 4 ? [el('p', 'where', 'In the center')] : []) : [el('p', 'where', ['On the left', 'In the middle', 'On the right'][i])]), el('h3', '', `${c.n} ${c.name}`), el('p', 'suit', c.suit),
        el('p', 'keys', cap(c.keys)), el('p', 'see', c.see), el('p', 'ask', c.ask));
      out.push(li);
    });
    $('came').replaceChildren(...out);
  }
  async function pick(b) {
    if (!first) {
      first = b;
      b.classList.add('picked');
      label();
      say.textContent = `${card.get(now[slots().indexOf(b)]).name} picked up. Choose the card to swap it with.`;
      return;
    }
    const a = first;
    first = null;
    a.classList.remove('picked');
    if (a === b) { label(); say.textContent = 'Put back.'; return; }
    setBusy(true);
    const all = slots(), i = all.indexOf(a), j = all.indexOf(b), A = a.getBoundingClientRect(), B = b.getBoundingClientRect();
    [now[i], now[j]] = [now[j], now[i]];
    keep({ c: now });
    const mine = a.firstChild;
    a.replaceChildren(b.firstChild);
    b.replaceChildren(mine);
    shot.hidden = true;
    const fly = (e, dx, dy, up) => {
      e.classList.add('moving');
      return move(e, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: `translate(${dx / 2}px, ${dy / 2 + up}px) scale(1.04)` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.45,0,.3,1)' })
        .then(() => e.classList.remove('moving'));
    };
    await Promise.all([fly(a, B.left - A.left, B.top - A.top, -w * .16), fly(b, A.left - B.left, A.top - B.top, w * .1)]);
    new Set([a.closest('.row'), b.closest('.row')]).forEach((r) => shine(r, 700));
    label();
    readLenormand();
    say.textContent = `${card.get(now[i]).name} and ${card.get(now[j]).name} swapped places. The road still joins.`;
    count('swap-lenormand');
    setBusy(false);
  }
  const drawLenormand = () => {
    const pack = data.cards.map((c) => c.n);
    for (let i = pack.length - 1; i > 0; i--) { const j = random(i + 1); [pack[i], pack[j]] = [pack[j], pack[i]]; }
    return pack.slice(0, size());
  };

  /* ================= Dusk to Dawn: two cards, one sentence ================= */
  const pairOf = (c) => data.pairs.find((p) => (p.a === c[0] && p.b === c[1]) || (p.a === c[1] && p.b === c[0]));
  const recent = past.recent || [];
  const backs = LEN ? [] : [...table.querySelectorAll('img')];
  function apartTarot() {
    table.classList.add('apart');
    table.classList.remove('done');
    const s = slots(), wide = table.clientWidth, W = s[0].offsetWidth, out = Math.min(26, Math.max(0, (wide - 2 * W * .9) / 2 - 12));
    s.forEach((b, i) => { b.style.transform = `translate(${(i ? 1 : -1) * out}px, ${i ? -4 : 6}px) rotate(${i ? 3 : -4}deg) scale(.9)`; });
  }
  async function dealTarot(list, quick) {
    const p = pairOf(list), s = slots();
    if (now) {
      s.forEach((b, i) => b.replaceChildren(backs[i]));
      apartTarot();
      if (!quick) await wait(220);
    }
    now = null;
    showAfter(false);
    shot.hidden = true;
    table.classList.add('waiting');
    let faces;
    try { faces = await Promise.all([p.a, p.b].map((n) => load(file(n)))); } finally { table.classList.remove('waiting'); }
    now = [p.a, p.b];
    recent.push(data.pairs.indexOf(p));
    if (recent.length > 15) recent.shift();
    const cs = now.map((n) => card.get(n));
    await Promise.all(s.map((b, i) => wait(i * 420).then(() => flip(b, faces[i], cs[i].name, 560))));
    await wait(240);
    const from = s.map((b) => b.style.transform);
    table.classList.remove('apart');
    table.classList.add('done');
    s.forEach((b) => { b.style.transform = ''; });
    const closing = Promise.all(s.map((b, i) => move(b, [{ transform: from[i] }, { transform: 'none' }], { duration: 720, easing: 'cubic-bezier(.5,0,.2,1)' })));
    $('both').textContent = `${cs[0].name} + ${cs[1].name}`;
    const words = p.say.split(' '), box = $('sentence');
    box.setAttribute('aria-label', p.say);
    box.replaceChildren(...words.flatMap((t, i) => { const e = el('span', '', t); e.setAttribute('aria-hidden', 'true'); return i ? [' ', e] : [e]; }));
    if (!calm.matches) await Promise.race([closing, wait(430)]);
    $('both').hidden = box.hidden = false;
    $('intro').classList.add('small');
    await Promise.all([closing, ...[...box.children].map((e, i) => move(e, [{ opacity: 0, transform: 'translateY(.35em)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 75, easing: 'ease-out', fill: 'backwards' }))]);
    $('came').replaceChildren(...cs.map((c) => {
      const li = el('li'), im = new Image(240, 411);
      im.src = file(c.n);
      im.alt = '';
      li.append(im, el('h3', '', c.name), el('p', 'keys', cap(c.keys)), el('p', 'see', c.see));
      return li;
    }));
    say.textContent = `${cs[0].name} and ${cs[1].name}. ${p.say}`;
  }
  const drawTarot = () => {                               // no pair comes back until 15 others have been out
    const free = data.pairs.filter((_, i) => !recent.includes(i)), p = free[random(free.length)];
    return [p.a, p.b];
  };

  /* ================= both pages ================= */
  async function deal(list, quick) {
    if (busy) return;
    setBusy(true);
    $('oops').hidden = true;
    try {
      await (LEN ? dealLenormand : dealTarot)(list, quick);
      keep(LEN ? { c: now } : { c: now, recent });
      showAfter(true);
      draw.textContent = 'Draw again';
      draw.classList.replace(LEN ? 'btn-rose' : 'btn-gold', 'btn-soft');
    } catch (e) {
      $('oops').hidden = false;                           // a picture did not arrive
    }
    setBusy(false);
  }
  function newDraw() {
    if (busy) return;
    count('draw-' + NAME);
    if (!LEN) lede('Draw two cards. Get one sentence.');
    const top = table.getBoundingClientRect().top;       // on a short screen, make room for what is about to appear
    if (top < 0 || (innerHeight < 800 && top > 40)) scrollTo({ top: scrollY + top + 16, behavior: calm.matches ? 'auto' : 'smooth' });
    deal((LEN ? drawLenormand : drawTarot)());
  }
  function parse(s) {                                     // "1-24-14" → a spread, or null for anything else
    if (!/^\d{1,2}(-\d{1,2}){1,8}$/.test(s || '')) return null;
    const c = s.split('-').map(Number);
    if (new Set(c).size !== c.length || !c.every((n) => card.has(n))) return null;
    return (LEN ? c.length === 3 || c.length === 9 : c.length === 2 && pairOf(c)) ? c : null;
  }

  /* the picture: 1080 x 1350, painted here and never uploaded */
  function lines(g, text, most) {
    const out = [''];
    text.split(' ').forEach((t) => {
      const k = out.length - 1, next = out[k] ? out[k] + ' ' + t : t;
      if (g.measureText(next).width > most && out[k]) out.push(t); else out[k] = next;
    });
    return out;
  }
  function write(g, text, y, px, lead, most) {            // centered block of text; y is its middle
    let l;
    do { g.font = `600 ${px}px "Cormorant Garamond", Georgia, serif`; l = lines(g, text, most); px -= 2; } while (l.length > 3 && px > 40);
    for (let m = most, t = l; t.length === l.length && m > 200; m -= 20) { l = t; t = lines(g, text, m); }   // even lines, no word left alone
    l.forEach((t, i) => g.fillText(t, 540, y + (i - (l.length - 1) / 2) * (px + 2) * lead));
  }
  async function paint() {
    const pics = await Promise.all(now.map((n) => load(file(n)))), cv = document.createElement('canvas'), g = cv.getContext('2d');
    await Promise.all([document.fonts.load('600 60px "Cormorant Garamond"'), document.fonts.load('400 26px "DM Sans"'), document.fonts.load('700 26px "DM Sans"')]).catch(() => {});
    cv.width = 1080;
    cv.height = 1350;
    g.imageSmoothingQuality = 'high';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (LEN) {
      const land = await load(DIR + 'land.webp'), nine = now.length === 9;
      g.fillStyle = '#F8E1DC';
      g.fillRect(0, 0, 1080, 1350);
      const cw = nine ? 232 : 360, ch = cw * 1.5, x0 = 540 - cw * 1.5, y0 = nine ? 128 : 346, gap = nine ? 8 : 0;
      for (let r = 0; r < now.length / 3; r++) {
        const y = y0 + r * (ch + gap);
        if (nine) [x0 - cw, x0 + 3 * cw].forEach((x) => g.drawImage(land, x, y, cw, ch));
        for (let i = 0; i < 3; i++) g.drawImage(pics[r * 3 + i], x0 + i * cw, y, cw, ch);
      }
      g.fillStyle = '#2D3748';
      if (nine) {
        write(g, $('phrase').textContent, 66, 50, 1, 1000);
        g.fillStyle = '#A8324C';
        write(g, card.get(now[4]).ask, 1242, 42, 1, 1000);
      } else {
        write(g, $('phrase').textContent, 186, 84, 1, 860);
        g.fillStyle = '#A8324C';
        write(g, card.get(now[1]).ask, 1052, 62, 1.04, 880);
      }
    } else {
      const sky = g.createLinearGradient(0, 0, 0, 1350);
      [[0, '#0D1430'], [.6, '#1B2A5A'], [1, '#4A3568']].forEach(([a, c]) => sky.addColorStop(a, c));
      g.fillStyle = sky;
      g.fillRect(0, 0, 1080, 1350);
      const cw = 420, ch = Math.round(cw * 411 / 240);
      pics.forEach((im, i) => {
        const x = i ? 552 : 108;
        g.save();
        g.shadowColor = 'rgba(0,0,0,.5)';
        g.shadowBlur = 44;
        g.shadowOffsetY = 18;
        g.beginPath();
        g.roundRect ? g.roundRect(x, 92, cw, ch, 18) : g.rect(x, 92, cw, ch);
        g.fillStyle = '#F3E9C7';
        g.fill();
        g.shadowColor = 'transparent';
        g.clip();
        g.drawImage(im, x, 92, cw, ch);
        g.restore();
      });
      g.fillStyle = '#FAF3DF';
      write(g, pairOf(now).say, 1048, 84, 1.02, 920);
    }
    g.fillStyle = LEN ? '#2D3748' : '#CDD3EA';
    g.font = '400 27px "DM Sans", sans-serif';
    g.fillText(`${LEN ? 'Rose Road Lenormand' : 'Dusk to Dawn Tarot'}  ·  kelorastudio.github.io`, 540, LEN && now.length === 9 ? 1312 : 1290);
    return cv;
  }
  async function savePicture() {
    if (busy || !now) return;
    count('save-' + NAME);
    const cv = await paint(), name = `kelora-${NAME}-${now.join('-')}.png`;
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png')), f = new File([blob], name, { type: 'image/png' });
    const touch = matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    if (touch) {                                          // browsers inside other apps often block downloads: show it to press and hold
      const im = shot.querySelector('img');
      im.src = cv.toDataURL('image/png');
      im.alt = 'Your cards, ready to save';
      shot.hidden = false;
      shot.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
      say.textContent = 'The picture is ready. Press and hold it to save it.';
      return;
    }
    const a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    tell(save, 'Picture saved');
  }
  function tell(b, text) {
    const was = b.dataset.name || (b.dataset.name = b.textContent);
    b.textContent = text;
    say.textContent = text + '.';
    clearTimeout(b.timer);
    b.timer = setTimeout(() => { b.textContent = was; }, 2600);
  }
  async function copyLink() {
    const url = `${location.origin}${location.pathname}?c=${now.join('-')}`;
    try { await navigator.clipboard.writeText(url); } catch (e) {
      const t = el('textarea');
      t.value = url;
      t.readOnly = true;
      t.style.cssText = 'position:fixed;top:0;opacity:0';
      document.body.append(t);
      t.select();
      const ok = document.execCommand && document.execCommand('copy');
      t.remove();
      copy.focus({ preventScroll: true });
      if (!ok) { window.prompt('Copy this link', url); return; }
    }
    tell(copy, 'Link copied');
  }

  draw.addEventListener('click', newDraw);
  save.addEventListener('click', savePicture);
  copy.addEventListener('click', copyLink);
  table.addEventListener('click', (ev) => {
    const b = ev.target.closest('.slot');
    if (!b || busy) return;
    if (LEN && now) pick(b); else if (!now) newDraw();
  });
  if (LEN) {
    document.querySelectorAll('[name=size]').forEach((r) => r.addEventListener('change', () => {
      if (busy) { document.querySelector(`[name=size][value="${slots().length}"]`).checked = true; return; }
      now = null;
      keep({ c: null });
      showAfter(false);
      shot.hidden = true;
      lay(size());
      draw.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
      draw.textContent = 'Tap to draw';
      draw.classList.replace('btn-soft', 'btn-rose');
    }));
    addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && first && !busy) pick(first); });
    addEventListener('resize', measure);
    lay(3);
  } else {
    addEventListener('resize', () => { if (table.classList.contains('apart') && !busy) apartTarot(); });
    apartTarot();
  }

  const start = parse(shared) || parse((past.c || []).join('-'));
  if (start) {
    if (LEN) { document.querySelector(`[name=size][value="${start.length}"]`).checked = true; lay(start.length); }
    if (parse(shared)) lede(LEN ? 'Someone sent you these cards. You can draw your own, too.' : 'Someone sent you this pair. You can draw your own, too.');
    deal(start, true);
  }
})();
