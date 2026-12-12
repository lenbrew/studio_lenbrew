'use strict';
/* SHIKITORI — 色道取組12番 網頁版（規則 v1.4：偏愛色） */

const COLORS = ['r', 'p', 'y', 'b'];
const CNAME = { r: '紅', p: '紫', y: '金', b: '青' };
const GSTARS = [1, 1, 2, 2, 3];
const STAGES = [
  { name: '雪之座', img: 'assets/stage_snow.webp' },
  { name: '月之座', img: 'assets/stage_moon.webp' },
  { name: '花之座', img: 'assets/stage_sakura.webp' },
];
const $ = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function geishaDeck(dual) {
  const d = [];
  COLORS.forEach((c, ci) => GSTARS.forEach((s, i) => {
    // i===0 的 1★：雙色規則用雙色美術，其他規則用單色舊圖
    const img = i === 0 && !dual ? `assets/g_${c}_0_mono.webp` : `assets/g_${c}_${i}.webp`;
    const g = { id: `g_${c}_${i}`, k: 'g', c, s, img };
    if (dual && i === 0) g.c2 = COLORS[(ci + 1) % 4]; // 每色 1 張 1★ 雙色見習（副色＝下一色）
    d.push(g);
  }));
  return d;
}
const gColors = (g) => (g.c2 ? [g.c, g.c2] : [g.c]);
// 舞台偏愛色：v1.8 起，偏愛色標記牌上的所有顏色都算
const favOf = (si) => (S.rules.dualFav ? gColors(S.fav[si]) : [S.fav[si].c]);
const gTag = (g) => (g.c2 ? `<i class="c2tag ${g.c2}" title="雙色：${CNAME[g.c]}＋${CNAME[g.c2]}"></i>` : '');
function decoDeck(p) {
  const d = [];
  COLORS.forEach((c) => [1, 3].forEach((s) => d.push({ id: `d${p}_${c}_${s}`, k: 'd', c, s, img: `assets/d_${c}_${s}.webp` })));
  return d;
}
const cardLabel = (x) => `${CNAME[x.c]}${x.c2 ? CNAME[x.c2] : ''}${x.s}★`;

/* ---------- 規則核心 ---------- */
function comboVal(g, d, favColor) {
  const F = Array.isArray(favColor) ? favColor : [favColor];
  if (S && S.rules.score === 'sum') {
    // 一律相加；藝妓（任一色）是偏愛色 +1、飾品是偏愛色 +1
    const fav = (gColors(g).some((c) => F.includes(c)) ? 1 : 0) + (F.includes(d.c) ? 1 : 0);
    return { v: g.s + d.s + fav, fav };
  }
  const v = g.c === d.c ? g.s + d.s : Math.min(g.s, d.s);
  const fav = F.some((c) => c === g.c || c === d.c) ? 1 : 0;
  return { v: v + fav, fav };
}
function evalStage(combos, favColor) {
  const match = (a, b) => a.d.c === b.d.c && gColors(a.g).some((c) => gColors(b.g).includes(c));
  const vals = [[], []];
  const detail = combos.map((x) => {
    const isVoid = combos.some((y) => y.p !== x.p && match(x, y));
    const { v, fav } = comboVal(x.g, x.d, favColor);
    if (!isVoid) vals[x.p].push(v);
    return { void: isVoid, v, fav };
  });
  vals.forEach((v) => v.sort((a, b) => b - a));
  let res = -1;
  const sum = (v) => v.reduce((a, b) => a + b, 0);
  if (S && S.rules.tb === 'sum') {
    // v1.6：先比最高一組，相同再比該座有效星數總和，仍同則平手
    const a = vals[0][0] || 0, b = vals[1][0] || 0;
    if (a !== b) res = a > b ? 0 : 1;
    else if (sum(vals[0]) !== sum(vals[1])) res = sum(vals[0]) > sum(vals[1]) ? 0 : 1;
  } else {
    const n = Math.max(vals[0].length, vals[1].length);
    for (let i = 0; i < n; i++) {
      const a = vals[0][i] || 0, b = vals[1][i] || 0;
      if (a !== b) { res = a > b ? 0 : 1; break; }
    }
  }
  return { res, vals, detail };
}

/* ---------- 狀態 ---------- */
let S = null;
let busy = false;

function newGame(mode, firstOpt, rules) {
  const gdeck = shuffle(geishaDeck(rules.dual));
  const fav = [gdeck.pop(), gdeck.pop(), gdeck.pop()];
  const display = Array.from({ length: rules.disp }, () => gdeck.pop());
  const ddeck = [shuffle(decoDeck(0)), shuffle(decoDeck(1))];
  const sortH = (h) => (rules.hand >= 8 ? h.sort((a, b) => COLORS.indexOf(a.c) - COLORS.indexOf(b.c) || a.s - b.s) : h);
  const hand = [sortH(ddeck[0].splice(0, rules.hand)), sortH(ddeck[1].splice(0, rules.hand))];
  const first = firstOpt === 'rand' ? (Math.random() < 0.5 ? 0 : 1) : Number(firstOpt);
  S = {
    mode, first, rules, t: 0, gdeck, fav, display, ddeck, hand,
    stages: [0, 1, 2].map(() => ({ combos: [], revealed: false, result: null, eval: null })),
    wins: [0, 0], over: false, selG: null, selD: null, log: [], lastPlaced: null, viewer: 0,
    names: mode === 'ai' ? ['你', '電腦'] : ['甲', '乙'],
  };
  S.viewer = mode === 'hot' ? cur() : 0;
  log(`${rules.label}${MATCH ? `・三番勝負第 ${MATCH.game} 局` : ''}`);
  log(`開局：偏愛色 ${S.fav.map((f, i) => `${STAGES[i].name}${favOf(i).map((c) => CNAME[c]).join('')}`).join('、')}；${S.names[first]}先手`);
}
const cur = () => (S.first + S.t) % 2;
const ownCount = (st, p) => st.combos.filter((x) => x.p === p).length;

function legalStages(p) {
  const cap = S.rules.cap || 4;
  let res = [0, 1, 2].filter((i) => !S.stages[i].revealed && S.stages[i].combos.length < cap && ownCount(S.stages[i], p) < 3);
  if (!res.length) res = [0, 1, 2].filter((i) => !S.stages[i].revealed && S.stages[i].combos.length < cap);
  return res;
}
function log(s) { S.log.push(s); }

async function place(p, gi, di, si) {
  const g = S.display.splice(gi, 1)[0];
  if (S.gdeck.length) S.display.push(S.gdeck.pop());
  const d = S.hand[p].splice(di, 1)[0];
  const st = S.stages[si];
  st.combos.push({ p, g, d });
  if (S.ddeck[p].length) S.hand[p].push(S.ddeck[p].shift());
  S.lastPlaced = { si, idx: st.combos.length - 1 };
  log(`第${S.t + 1}番 ${S.names[p]}：${cardLabel(g)}藝妓 → ${STAGES[si].name}`);
  S.selG = S.selD = null;
  render();
  if (st.combos.length >= (S.rules.cap || 4)) {
    await sleep(450);
    await revealSeq(si, false);
  }
  S.t++;
  if (S.wins[0] >= 2 || S.wins[1] >= 2) return finish(S.wins[0] >= 2 ? 0 : 1, 'stage');
  if (S.t >= 12) {
    // 第 12 番結束：終演轉場 → 未揭幕的舞台逐座揭幕
    const left = [0, 1, 2].filter((i) => !S.stages[i].revealed);
    S.finale = true; S.skip = false;
    if (S.mode === 'hot') S.viewer = -1;
    render();
    await sleep(500);
    const G = S;
    if (left.length) await curtain(left.length);
    for (const i of left) {
      if (S !== G) return;
      await revealSeq(i, true);
      if (S !== G) return;
      if (S.wins[0] >= 2 || S.wins[1] >= 2) break;
    }
    S.focus = null; render();
    await wait(500);
    if (S !== G) return;
    S.finale = false;
    if (S.wins[0] >= 2 || S.wins[1] >= 2) return finish(S.wins[0] >= 2 ? 0 : 1, 'stage');
    return finishTiebreak();
  }
}

/* ---------- 揭幕轉場 ---------- */
// 可點畫面加速：S.skip 為真時等待縮短
const wait = (ms) => sleep(S && S.skip ? Math.min(ms, 120) : ms);

async function curtain(n) {
  const el = $('#curtain');
  $('#curtainSub').textContent = n >= 3 ? '三座舞台，依序揭幕' : `剩下 ${n} 座舞台，依序揭幕`;
  el.className = 'curtain show';
  await sleep(30);
  el.classList.add('close');
  await wait(750);
  el.classList.add('text');
  await wait(1300);
  el.classList.remove('text', 'close');
  await wait(750);
  el.className = 'curtain';
}

async function revealSeq(si, finale) {
  const G = S;
  S.focus = si; S.banner = si;
  render();
  const node = document.querySelector(`.stage[data-si="${si}"]`);
  if (node && node.scrollIntoView) node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  await wait(finale ? 1000 : 700);
  if (S !== G) return;
  S.banner = null;
  reveal(si);
  await wait(finale ? 1900 : 1300);
  if (S !== G) return;
  if (!finale) { S.focus = null; render(); }
}

function reveal(si) {
  const st = S.stages[si];
  st.revealed = true;
  st.eval = evalStage(st.combos, favOf(si));
  st.result = st.eval.res;
  if (st.result >= 0) S.wins[st.result]++;
  const v = st.eval.vals;
  const nv = st.eval.detail.filter((x) => x.void).length;
  const msg = st.result < 0 ? `${STAGES[si].name}揭幕：平手` : `${STAGES[si].name}揭幕：${S.names[st.result]}勝`;
  log(`${msg}（${S.names[0]} ${v[0].join('/') || '—'} 對 ${S.names[1]} ${v[1].join('/') || '—'}${nv ? `，撞衫作廢 ${nv} 組` : ''}）`);
  toast(msg + (nv ? `・撞衫 ${nv} 組` : ''));
  render(si);
}

function finishTiebreak() {
  if (S.wins[0] !== S.wins[1]) return finish(S.wins[0] > S.wins[1] ? 0 : 1, 'stage');
  const best = [0, 0], tot = [0, 0];
  S.stages.forEach((st) => [0, 1].forEach((p) => {
    const v = st.eval.vals[p];
    if (v.length) best[p] = Math.max(best[p], v[0]);
    tot[p] += v.reduce((a, b) => a + b, 0);
  }));
  const byBest = () => best[0] !== best[1] && finish(best[0] > best[1] ? 0 : 1, `破平：單組最高有效星等 ${best[0]} 對 ${best[1]}`);
  const byTot = () => tot[0] !== tot[1] && finish(tot[0] > tot[1] ? 0 : 1, `破平：三座有效星等總和 ${tot[0]} 對 ${tot[1]}`);
  if (S.rules.tb === 'sum') { if (byTot() !== false) return; if (byBest() !== false) return; }
  else { if (byBest() !== false) return; if (byTot() !== false) return; }
  return finish(S.first, '破平：各項相同，先手勝');
}

function finish(w, reason) {
  S.over = true;
  if (reason === 'stage') reason = S.t < 12 ? `率先拿下 2 座舞台（第 ${S.t} 番提前結束）` : `贏得較多舞台（${S.wins[w]} 比 ${S.wins[1 - w]}）`;
  log(`結果：${S.names[w]}獲勝 — ${reason}`);
  // 揭露所有未揭幕舞台的牌（只顯示，不結算）
  S.viewAll = true; S.focus = null; S.finale = false;
  render();
  const title = S.mode === 'ai' ? (w === 0 ? '🎉 你贏了！' : '電腦獲勝') : `🎉 ${S.names[w]} 獲勝！`;
  $('#endTitle').textContent = title;
  $('#endReason').textContent = reason;
  $('#endStages').innerHTML = S.stages.map((st, i) => {
    let r = '未揭幕';
    if (st.revealed) r = st.result < 0 ? '平手' : `${S.names[st.result]}勝`;
    return `<div><b>${STAGES[i].name}</b>${r}</div>`;
  }).join('');
  let again = '再來一局';
  if (MATCH) {
    MATCH.wins[w]++;
    const done = MATCH.wins[w] >= 2;
    const sc = `三番勝負 ${S.names[0]} ${MATCH.wins[0]} : ${MATCH.wins[1]} ${S.names[1]}`;
    $('#endReason').innerHTML = `${reason}<br><b class="match">${sc}</b>`;
    if (done) {
      $('#endTitle').textContent = S.mode === 'ai' ? (w === 0 ? '🏆 你贏得三番勝負！' : '電腦贏得三番勝負') : `🏆 ${S.names[w]} 贏得三番勝負！`;
      MATCH.done = true; again = '再來一場';
    } else { again = `下一局（第 ${MATCH.game + 1} 局）`; }
  }
  $('#btnAgain').textContent = again;
  setTimeout(() => openModal('end'), S.t >= 12 ? 1100 : 900);
}

/* ---------- AI ---------- */
function aiMove(p) {
  const o = 1 - p;
  const stages = legalStages(p);
  const cands = [];
  S.display.forEach((g, gi) => S.hand[p].forEach((d, di) => stages.forEach((si) => cands.push([gi, di, si]))));
  // 對手已知（已揭幕）的飾品
  const known = new Set();
  const hidden = [];
  S.stages.forEach((st, si) => st.combos.forEach((x, idx) => {
    if (x.p !== o) return;
    if (st.revealed) known.add(x.d.c + x.d.s); else hidden.push({ si, idx, g: x.g });
  }));
  const score = new Array(cands.length).fill(0);
  const SAMPLES = 40;
  for (let k = 0; k < SAMPLES; k++) {
    let pool = decoDeck(o).filter((d) => !known.has(d.c + d.s));
    const assign = {};
    shuffle(hidden.slice()).forEach((h) => {
      const fav = favOf(h.si);
      const w = pool.map((d) => (d.c === h.g.c ? 3 : 1) * (fav.includes(d.c) ? 1.4 : 1) * (d.s === 3 ? 1.2 : 1));
      let x = Math.random() * w.reduce((a, b) => a + b, 0), j = 0;
      for (; j < w.length - 1; j++) { x -= w[j]; if (x <= 0) break; }
      assign[h.si + ':' + h.idx] = pool[j];
      pool = pool.filter((_, q) => q !== j);
    });
    const view = S.stages.map((st, si) => st.combos.map((x, idx) => (x.p === o && !st.revealed ? { p: x.p, g: x.g, d: assign[si + ':' + idx] } : x)));
    cands.forEach(([gi, di, si], ci) => {
      const g = S.display[gi], d = S.hand[p][di];
      let tot = 0;
      for (let t = 0; t < 3; t++) {
        const st = S.stages[t];
        if (st.revealed) { tot += st.result < 0 ? 0.5 : st.result === p ? 1 : 0; continue; }
        const combos = t === si ? view[t].concat([{ p, g, d }]) : view[t];
        const r = evalStage(combos, favOf(t)).res;
        const base = r < 0 ? 0.5 : r === p ? 1 : 0;
        const cert = Math.max(combos.length / (S.rules.cap || 4), (S.t + 1) / 12);
        tot += 0.5 + (base - 0.5) * Math.min(1, cert);
      }
      tot += 0.02 * comboVal(g, d, favOf(si)).v;
      score[ci] += tot;
    });
  }
  let best = 0;
  score.forEach((s, i) => { if (s + Math.random() * 1e-6 > score[best]) best = i; });
  return cands[best];
}

/* ---------- 回合控制 ---------- */
async function nextTurn() {
  if (S.over) return;
  const p = cur();
  if (S.mode === 'ai' && p === 1) {
    busy = true;
    render();
    await sleep(700);
    const [gi, di, si] = aiMove(1);
    S.selG = gi; render(); await sleep(450);
    await place(1, gi, di, si);
    busy = false;
    render();
    return nextTurn();
  }
  if (S.mode === 'hot') {
    if (S.viewer !== p) {
      S.viewer = -1; render();
      $('#passTitle').textContent = `輪到 ${S.names[p]}`;
      $('#passMsg').textContent = '請把裝置交給對方，確認對方看不到再按下。';
      openModal('pass');
      return;
    }
  }
  render();
}

async function tryPlace(si) {
  if (busy || S.over) return;
  const p = cur();
  if (S.mode === 'ai' && p !== 0) return;
  if (S.selG == null || S.selD == null) return;
  if (!legalStages(p).includes(si)) return;
  busy = true;
  await place(p, S.selG, S.selD, si);
  busy = false;
  nextTurn();
}

/* ---------- 繪製 ---------- */
function comboHTML(x, st, si, idx, viewer) {
  const showD = st.revealed || x.p === viewer || S.viewAll;
  const mine = x.p === viewer;
  let cls = 'combo' + (mine ? ' mine' : '');
  let badge = '';
  if (st.revealed) {
    const dt = st.eval.detail[idx];
    if (dt.void) cls += ' void';
    else badge = `<span class="v${dt.fav ? ' vf' : ''}">${dt.v}★</span>`;
  } else if (mine) {
    const cv = comboVal(x.g, x.d, favOf(si));
    badge = `<span class="v${cv.fav ? ' vf' : ''}">${cv.v}★</span>`;
  }
  if (S.lastPlaced && S.lastPlaced.si === si && S.lastPlaced.idx === idx) cls += ' new';
  const d = showD ? `<img class="d" src="${x.d.img}" alt="${cardLabel(x.d)}">` : '<i class="d back"></i>';
  return `<div class="${cls}" title="${cardLabel(x.g)}藝妓${showD ? '＋' + cardLabel(x.d) + '飾' : ''}"><img class="g" src="${x.g.img}" alt="">${gTag(x.g)}${d}${badge}</div>`;
}

function render(flipSi) {
  if (!S) return;
  const p = cur();
  const viewer = S.mode === 'ai' ? 0 : S.viewer;
  const bottom = S.mode === 'ai' ? 0 : (viewer < 0 ? (S.lastViewer ?? 0) : viewer);
  if (viewer >= 0) S.lastViewer = viewer;
  const top = 1 - bottom;
  const legal = (!S.over && !busy && viewer === p && S.selG != null && S.selD != null) ? legalStages(p) : [];

  $('#turnInfo').innerHTML = S.over ? '<b>對局結束</b>' : S.finale ? '<b>終演・揭幕</b>' : `第 <b>${Math.min(S.t + 1, 12)}</b> / 12 番・${S.names[p]}的回合`;
  $('#scoreInfo').innerHTML = (MATCH ? `<span class="mtag">三番勝負 第${MATCH.game}局 ${MATCH.wins[0]}:${MATCH.wins[1]}</span> ` : '') + `舞台 ${S.names[0]} <b>${S.wins[0]}</b> : <b>${S.wins[1]}</b> ${S.names[1]}`;

  const strip = (q) => `<span class="name">${S.names[q]}${q === S.first ? '（先手）' : ''}</span>${!S.over && !S.finale && q === p ? '<span class="turnmark">行動中</span>' : ''}<span class="wins">贏 ${S.wins[q]} 座</span><span class="backs" title="手牌 ${S.hand[q].length}・牌庫 ${S.ddeck[q].length}">${'<i></i>'.repeat(S.hand[q].length)}</span>`;
  $('#stripTop').innerHTML = strip(top);
  $('#stripBottom').innerHTML = strip(bottom);

  $('#stages').classList.toggle('spotlight', S.focus != null);
  $('#stages').innerHTML = S.stages.map((st, si) => {
    const sideHTML = (q) => st.combos.map((x, idx) => (x.p === q ? comboHTML(x, st, si, idx, viewer) : '')).join('');
    let res = '';
    if (st.revealed) res = `<div class="result"><span class="${st.result < 0 ? 'tie' : ''}">${st.result < 0 ? '平手' : S.names[st.result] + ' 勝'}</span></div>`;
    const f = S.fav[si];
    return `<div class="stage${legal.includes(si) ? ' legal' : ''}${st.revealed ? ' revealed' : ''}${flipSi === si ? ' flip' : ''}${S.focus === si ? ' focus' : ''}" data-si="${si}">
      <div class="side top">${sideHTML(top)}</div>
      <div class="stage-head"><img class="art" src="${STAGES[si].img}" alt=""><div class="sname">${STAGES[si].name}</div>
        <div class="fav"><img src="${f.img}" alt="">偏愛${favOf(si).map((c) => `<span class="dot ${c}"></span>${CNAME[c]}`).join('')}</div>
        <div class="count">${st.combos.length}/${S.rules.cap || 4}</div></div>
      <div class="side bottom">${sideHTML(bottom)}</div>${res}${S.banner === si ? `<div class="banner"><span>${STAGES[si].name}</span><small>揭幕</small></div>` : ''}</div>`;
  }).join('');

  const myTurn = !S.over && !busy && viewer === p;
  $('#display').innerHTML = S.display.map((g, i) => `<button class="card${S.selG === i ? ' sel' : ''}${!myTurn && !(busy && S.selG === i) ? ' dim' : ''}" data-g="${i}" title="${cardLabel(g)}"><img src="${g.img}" alt="${cardLabel(g)}"></button>`).join('') || '<div class="card empty"></div>';
  const handOwner = bottom;
  const showHand = viewer === handOwner || S.mode === 'ai';
  const many = S.rules.hand >= 8;
  $('#hand').classList.toggle('many', many);
  document.querySelector('.tray').classList.toggle('stack', many);
  $('#hand').innerHTML = showHand
    ? (S.hand[handOwner].map((d, i) => `<button class="card${S.selD === i && myTurn ? ' sel' : ''}${!myTurn ? ' dim' : ''}" data-d="${i}" title="${cardLabel(d)}"><img src="${d.img}" alt="${cardLabel(d)}"></button>`).join('') || '<div class="card empty"></div>')
    : '';
  $('#gdeckCount').textContent = `（牌庫 ${S.gdeck.length}）`;
  $('#ddeckCount').textContent = many ? `（手上 ${S.hand[handOwner].length} 張）` : `（牌庫 ${S.ddeck[handOwner].length}）`;
  document.querySelector('.tray-group:last-child .tray-label').firstChild.textContent = S.mode === 'ai' ? '你的飾品 ' : `${S.names[handOwner]}的飾品 `;

  let hint = '';
  if (S.over) hint = '對局結束。可點右上 ≡ 看完整紀錄。';
  else if (S.finale) hint = '十二番結束，<b>揭幕中</b>…（點畫面可加速）';
  else if (busy && S.mode === 'ai' && p === 1) hint = '電腦思考中…';
  else if (myTurn) {
    if (S.selG == null && S.selD == null) hint = '① 點一張<b>展示區藝妓</b>　② 點一張<b>飾品</b>　③ 點發光的舞台';
    else if (S.selG == null) hint = '再選一張<b>展示區藝妓</b>';
    else if (S.selD == null) hint = '再選一張<b>飾品</b>';
    else {
      const g = S.display[S.selG], d = S.hand[p][S.selD];
      const same = g.c === d.c;
      const sumMode = S.rules.score === 'sum';
      const favs = [0, 1, 2].filter((i) => legal.includes(i)).map((i) => `${STAGES[i].name.slice(0, 1)}${comboVal(g, d, favOf(i)).v}★`).join('・');
      hint = `${cardLabel(g)}＋${cardLabel(d)}（${sumMode ? '星數相加' : same ? '同色相加' : '異色取低'}）→ 點舞台登台：${favs}`;
    }
  }
  $('#hint').innerHTML = hint;
}

/* ---------- 事件 ---------- */
function openModal(id) { $('#' + id).classList.add('open'); }
function closeModal(el) { el.closest('.modal').classList.remove('open'); }
function showScreen(id) { document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id)); }
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

document.addEventListener('click', (e) => {
  if (S && S.finale) { S.skip = true; return; }
  const t = e.target.closest('[data-start],[data-open],[data-close],[data-g],[data-d],.stage');
  if (!t) return;
  if (t.dataset.start) {
    const first = document.querySelector('input[name=first]:checked').value;
    const rules = document.querySelector('input[name=rules]:checked').value;
    const fmt = document.querySelector('input[name=fmt]:checked').value;
    startGame(t.dataset.start, first, rules, fmt);
  } else if (t.dataset.open) {
    if (t.dataset.open === 'rules') openModal('rules');
  } else if (t.hasAttribute('data-close')) {
    closeModal(t);
  } else if (t.dataset.g != null) {
    if (!S || S.over || busy) return;
    if (S.mode === 'ai' && cur() !== 0) return;
    const i = Number(t.dataset.g); S.selG = S.selG === i ? null : i; render();
  } else if (t.dataset.d != null) {
    if (!S || S.over || busy) return;
    if (S.mode === 'ai' && cur() !== 0) return;
    const i = Number(t.dataset.d); S.selD = S.selD === i ? null : i; render();
  } else if (t.classList.contains('stage')) {
    if (!S) return;
    const si = Number(t.dataset.si);
    if (S.selG == null || S.selD == null) {
      if (!S.over && !busy) toast('先選一張藝妓和一張飾品');
      return;
    }
    if (!legalStages(cur()).includes(si)) { toast('這座舞台不能放（已滿或你已放 3 組）'); return; }
    tryPlace(si);
  }
});
document.querySelectorAll('.modal').forEach((m) => m.addEventListener('click', (e) => {
  if (e.target === m && !m.classList.contains('pass')) m.classList.remove('open');
}));

let lastMode = 'ai', lastFirst = 'rand', lastRules = null, MATCH = null;
const RULESETS = {
  v18: { disp: 3, hand: 8, score: 'sum', dual: true, tb: 'sum', cap: 6, dualFav: true, label: '規則 v1.8（v1.7＋雙色偏愛色）' },
  v17: { disp: 3, hand: 8, score: 'sum', dual: true, tb: 'sum', cap: 6, label: '規則 v1.7 試作（v1.6＋每座最多 6 組）' },
  v16: { disp: 3, hand: 8, score: 'sum', dual: true, tb: 'sum', label: '規則 v1.6 試作（試作二＋雙色見習＋新破平）' },
  v15b: { disp: 3, hand: 8, score: 'sum', label: '規則 v1.5 試作二（展示 3・飾品全拿・一律相加・偏愛色每張 +1）' },
  v15: { disp: 3, hand: 8, label: '規則 v1.5 試作（展示 3 張・飾品全拿）' },
  v14: { disp: 2, hand: 3, label: '規則 v1.4（展示 2 張・抽牌補到 3 張）' },
};
function startGame(mode, first, rules, format) {
  lastMode = mode; lastFirst = first; lastRules = rules;
  if (format === 'bo3') MATCH = { wins: [0, 0], game: 1, done: false, prevFirst: null };
  else if (format === 'single') MATCH = null;
  let f = first;
  if (MATCH && MATCH.prevFirst != null) f = String(1 - MATCH.prevFirst);
  newGame(mode, f, RULESETS[rules]);
  if (MATCH) MATCH.prevFirst = S.first;
  busy = false;
  showScreen('game');
  render();
  toast(`偏愛色：${S.fav.map((f, i) => STAGES[i].name.slice(0, 1) + favOf(i).map((c) => CNAME[c]).join('')).join('・')}｜${S.names[S.first]}先手`);
  if (mode === 'hot') { S.viewer = -2; }
  nextTurn();
}
$('#passGo').onclick = () => { $('#pass').classList.remove('open'); S.viewer = cur(); render(); };
$('#btnHome').onclick = () => { if (!S || S.over || confirm('離開目前對局？')) { S = null; showScreen('title'); } };
$('#btnLog').onclick = () => { $('#logList').innerHTML = S ? S.log.map((l) => `<li>${l}</li>`).join('') : ''; openModal('logModal'); };
$('#btnAgain').onclick = () => {
  $('#end').classList.remove('open');
  if (MATCH && !MATCH.done) { MATCH.game++; startGame(lastMode, lastFirst, lastRules, 'cont'); }
  else startGame(lastMode, lastFirst, lastRules, MATCH ? 'bo3' : 'single');
};
$('#btnView').onclick = () => { $('#end').classList.remove('open'); };
$('#btnMenu').onclick = () => { $('#end').classList.remove('open'); S = null; showScreen('title'); };

// 測試用：暴露給自動測試
window.__shiki = { get S() { return S; }, aiMove, legalStages, evalStage, cur, startGame, tryPlace, comboVal, favOf };
