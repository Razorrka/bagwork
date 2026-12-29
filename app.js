import { Bag } from './bag.js';
import { pick, REASONS, deepest, agrees, usd, pct, age } from './signals.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), go = $('go'), status = $('status'), sheet = $('sheet');
const bag = new Bag($('cv'), stage);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const calm = bag.calm;
const FRESH = 30000, PAST = 'bagwork.picks';
let cache = null, busy = false;

const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };

/* ---------- live data ---------- */
async function getJson(url) {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
}
const LISTS = ['toptrending/1h', 'toptraded/1h', 'toporganicscore/1h', 'toptrending/5m'];
async function market() {
  if (cache && Date.now() - cache.at < FRESH) return cache;
  const got = await Promise.allSettled(LISTS.map(l => getJson(`https://datapi.jup.ag/v1/pools/${l}`)));
  const assets = got.flatMap(g => (g.status === 'fulfilled' ? (g.value.pools || []).map(p => p.baseAsset) : []));
  if (!assets.length) throw got.find(g => g.reason)?.reason || new Error('No coins came back');
  const result = pick(assets);
  for (const c of result.coins) if (/^https:/.test(c.icon)) { c.img = new Image(); c.img.referrerPolicy = 'no-referrer'; c.img.src = c.icon; }
  return (cache = { at: Date.now(), ...result });
}
const dexPrices = async ids => (ids.length ? deepest(await getJson(`https://api.dexscreener.com/tokens/v1/solana/${ids.slice(0, 30).join(',')}`)) : {});

/* ---------- the show ---------- */
async function run() {
  if (busy) return;
  busy = true; go.disabled = true; bag.idle = false;
  document.body.classList.remove('done'); stage.dataset.compact = '0'; sheet.hidden = true;
  scrollTo(0, 0); bag.want = 0; go.textContent = 'Working'; status.textContent = 'Reading the market';
  try {
    const m = await market();
    const second = dexPrices(m.picks.map(c => c.id)).catch(() => ({}));
    await fillBag(m.coins);
    await shake(m);
    await spill(m, await second);
  } catch (e) {
    console.error(e);
    bag.want = 0; bag.shakeTo = 0; bag.idle = true; sheet.hidden = true;
    document.body.classList.remove('done'); stage.dataset.compact = '0';
    status.textContent = navigator.onLine === false ? 'You’re offline. Connect and try again.' : 'Couldn’t get live coin data. Try again in a minute.';
    go.textContent = 'Try again';
  }
  busy = false; go.disabled = false;
}

async function fillBag(coins) {
  if (calm) { bag.want = 1; status.textContent = `${coins.length} meme coins in the bag`; return sleep(500); }
  const show = coins.slice(0, 60); let landed = 0;
  bag.landed = () => { landed++; bag.want = landed / show.length; status.textContent = `${Math.round(coins.length * landed / show.length)} meme coins in the bag`; };
  for (const c of show) { bag.drop(c); await sleep(2600 / show.length); }
  const until = Date.now() + 2500;
  while (landed < show.length && Date.now() < until) await sleep(40);
  bag.want = 1; await sleep(250);
}
async function shake(m) {
  bag.shakeTo = 0.55;
  for (const [k, say] of Object.entries(REASONS)) if (m.kept[k]) { status.textContent = say(m.kept[k]); await sleep(calm ? 300 : 800); bag.shakeTo = Math.min(1, bag.shakeTo + 0.15); }
}
async function spill(m, second) {
  render(m, second);
  stage.dataset.compact = '1'; sheet.hidden = false; document.body.classList.add('done');
  await sleep(calm ? 0 : 650);
  const rows = [...document.querySelectorAll('#picks details')];
  for (const [i, c] of m.picks.entries()) {
    const row = rows[i], show = () => { row.classList.remove('wait'); row.classList.add('hit'); };
    if (calm) { show(); continue; }
    const b = row.querySelector('.token').getBoundingClientRect();
    bag.spit(c, [b.x + b.width / 2, b.y + b.height / 2 + scrollY], show);
    bag.want = 1 - (i + 1) / m.picks.length * 0.9; await sleep(480);
  }
  bag.shakeTo = 0; bag.want = 0;
  await sleep(calm ? 0 : 900);
  bag.idle = true; go.textContent = 'Shake again';
  if (m.picks.length) remember(m.picks);
}

/* ---------- results ---------- */
function token(c) {
  const t = el('span', 'token'), letter = [...c.symbol.replace(/^\$/, '')][0]?.toUpperCase() || '$';
  if (!/^https:/.test(c.icon)) { t.textContent = letter; return t; }
  const i = new Image(); i.alt = ''; i.referrerPolicy = 'no-referrer'; i.onerror = () => { t.textContent = letter; }; i.src = c.icon; t.append(i);
  return t;
}
function render(m, second) {
  const n = m.picks.length;
  $('summary').replaceChildren(
    el('h2', '', n ? `${n === 1 ? 'This one is' : `These ${n} are`} making holders the most money` : 'Nothing worth spitting out'),
    el('p', '', n ? `Dollars added to holders’ bags in the last hour, on paper. ${m.passed.length} of ${m.coins.length} coins passed every check. Tap one to see its numbers.`
      : `None of the ${m.coins.length} coins passed every check right now. Shake again in a few minutes.`));
  $('picks').replaceChildren(...m.picks.map(c => {
    const checked = second[c.id], facts = [
      ['Average gain per holder, 1 hour', usd(c.gainPerHolder)],
      ['Price, last 5 minutes', pct(c.up5m)],
      ['Price, last 24 hours', pct(c.up24h)],
      ['Bought, 1 hour', usd(c.bought1h)],
      ['Sold, 1 hour', usd(c.sold1h)],
      ['Wallets trading, 1 hour', c.traders1h.toLocaleString('en-US')],
      ['Wallets that mostly bought', c.netBuyers1h == null ? '?' : c.netBuyers1h.toLocaleString('en-US')],
      ['Money in the pool', usd(c.liquidity)],
      ['Market cap', usd(c.mcap)],
      ['Holders', c.holders == null ? '?' : c.holders.toLocaleString('en-US')],
      ['Held by top 10 wallets', `${c.top10.toFixed(0)}%`],
      ['Can make more coins or freeze yours', 'No'],
      ['Coin age', age(c.ageMin)],
      ['Price matches DexScreener', !checked ? 'Couldn’t check' : agrees(c.price, checked.price) ? 'Yes' : 'No, be careful'],
    ];
    const dl = el('dl'); for (const [k, v] of facts) dl.append(el('dt', '', k), el('dd', '', v));
    const link = (text, href) => { const a = el('a', '', text); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
    const id = encodeURIComponent(c.id);
    return el('details', 'wait',
      el('summary', '', token(c), el('div', 'who', el('b', '', c.symbol), el('span', '', c.name)), el('div', 'won', el('b', '', `+${usd(c.gain)}`), el('span', '', `price ${pct(c.up1h)}`))),
      dl, el('div', 'links', link('Open in fomo', `https://fomo.family/tokens/solana/${id}`), link('See chart', `https://dexscreener.com/solana/${id}`)));
  }));
  pastPicks();
}

/* ---------- how earlier picks did ---------- */
function past() { try { const p = JSON.parse(localStorage.getItem(PAST)); return Array.isArray(p) ? p : []; } catch { return []; } }
function remember(picks) {
  const old = past(), known = new Set(old.map(p => p.id));
  const add = picks.filter(c => c.price && !known.has(c.id)).map(c => ({ id: c.id, symbol: c.symbol, price: c.price, at: Date.now() }));
  try { localStorage.setItem(PAST, JSON.stringify([...add, ...old].slice(0, 20))); } catch { /* private mode */ }
}
async function pastPicks() {
  const box = $('past'), list = past(); box.replaceChildren();
  if (!list.length) return;
  let now; try { now = await dexPrices(list.map(p => p.id)); } catch { return; }
  const rows = list.map(p => ({ ...p, move: now[p.id] ? (now[p.id].price / p.price - 1) * 100 : null }));
  const known = rows.filter(r => r.move != null);
  if (!known.length) return;
  box.replaceChildren(el('h2', '', 'How your earlier picks did'),
    el('p', 'fine-top', `${known.filter(r => r.move > 0).length} of ${known.length} are up since the bag first spat them out.`),
    el('ul', '', ...rows.map(r => el('li', '', el('div', '', el('b', '', r.symbol), ' ', el('span', '', Date.now() - r.at < 90000 ? 'just now' : `${age((Date.now() - r.at) / 60000)} ago`)),
      el('b', r.move == null ? '' : r.move >= 0 ? 'up' : 'down', r.move == null ? 'No price' : pct(r.move))))));
}

go.addEventListener('click', run);
stage.addEventListener('click', () => { if (stage.dataset.compact !== '1') run(); });
market().then(m => { if (!busy) status.textContent = `${m.coins.length} meme coins ready to go in`; }, () => { if (!busy) status.textContent = 'Tap to fill it with live meme coins'; });
