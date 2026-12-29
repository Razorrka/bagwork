// Turns raw market data into picks. No network, no DOM: every rule the app applies is here.

export const RULES = {
  maxTop10Pct: 35,     // top 10 wallets may hold at most this much of supply
  maxDevPct: 10,       // creator wallet
  minLiquidity: 25000, // USD in the pool
  minVolume1h: 25000,  // USD traded in the last hour
  minTraders1h: 100,   // different wallets trading in the last hour
  minAgeMin: 30,
  minUp1h: 5,          // % price rise over the last hour
  minUp5m: -3,         // % over the last 5 minutes; below this it is already dumping
  picks: 5,
};

const num = v => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

// Jupiter tags stocks, stablecoins, majors and DeFi tokens. What is left counts as a meme coin
// if it is tagged as one, came from a launchpad, or is a new coin nobody has listed yet.
const SERIOUS = /^(lst|stable|major|defi|stocks|xstocks|rwa|equities|commodities|etf|jup-lend.*)$/;
const SLURS = /n[i1]gg|f[a4]gg?[o0]t|\bk[i1]ke/i;
export function isMeme(a) {
  const tags = (a.tags || []).map(t => String(t).toLowerCase());
  if (tags.some(t => SERIOUS.test(t)) || SLURS.test(`${a.symbol} ${a.name}`)) return false;
  return !!a.launchpad || tags.some(t => t === 'meme' || t === 'launchpad' || t === 'unknown');
}

// Dollars the coin's total value grew by over the window: the paper gain shared by its holders.
export const paperGain = (mcap, pct) => (mcap == null || pct == null || pct <= -100 ? null : mcap - mcap / (1 + pct / 100));

export function normalize(a, now = Date.now()) {
  const h = a.stats1h || {}, m = a.stats5m || {}, d = a.stats24h || {}, au = a.audit || {};
  const born = Date.parse(a.firstPool?.createdAt || a.createdAt || '');
  const mcap = num(a.mcap) ?? num(a.fdv), up1h = num(h.priceChange), holders = num(a.holderCount);
  const gain = paperGain(mcap, up1h);
  return {
    id: a.id, symbol: String(a.symbol || '?').trim(), name: String(a.name || '').trim(), icon: a.icon || '',
    price: num(a.usdPrice), mcap, liquidity: num(a.liquidity), holders,
    up1h, up5m: num(m.priceChange), up24h: num(d.priceChange),
    bought1h: num(h.buyVolume) ?? 0, sold1h: num(h.sellVolume) ?? 0, volume1h: (num(h.buyVolume) ?? 0) + (num(h.sellVolume) ?? 0),
    traders1h: num(h.numTraders), netBuyers1h: num(h.numNetBuyers), // wallets that bought more than they sold
    top10: num(au.topHoldersPercentage), dev: num(au.devBalancePercentage),
    mintOff: au.mintAuthorityDisabled === true, freezeOff: au.freezeAuthorityDisabled === true, sus: au.isSus === true,
    ageMin: Number.isFinite(born) ? (now - born) / 60000 : null,
    gain, gainPerHolder: gain != null && holders ? gain / holders : null,
  };
}

// First reason a coin stays in the bag, or null when it passes everything. Missing data counts as a fail.
export function rejection(c, R = RULES) {
  const under = (v, min) => v == null || v < min;
  if (c.sus || !c.mintOff || !c.freezeOff || c.top10 == null || c.top10 > R.maxTop10Pct || (c.dev ?? 0) > R.maxDevPct) return 'rug';
  if (under(c.liquidity, R.minLiquidity) || under(c.volume1h, R.minVolume1h) || under(c.traders1h, R.minTraders1h) || under(c.ageMin, R.minAgeMin)) return 'thin';
  if (under(c.up1h, R.minUp1h) || c.gain == null) return 'flat';
  if (under(c.up5m, R.minUp5m) || c.bought1h <= c.sold1h) return 'fading';
  return null;
}

export const REASONS = {
  rug: n => `Kept ${n} with rug risk`,
  thin: n => `Kept ${n} too small to trust`,
  flat: n => `Kept ${n} not going up`,
  fading: n => `Kept ${n} already fading`,
};

export function pick(assets, now = Date.now(), R = RULES) {
  const coins = new Map();
  for (const a of assets) if (a?.id && !coins.has(a.id) && isMeme(a)) coins.set(a.id, normalize(a, now));
  const kept = { rug: 0, thin: 0, flat: 0, fading: 0 }, passed = [];
  for (const c of coins.values()) {
    const why = rejection(c, R);
    if (why) kept[why]++; else passed.push(c);
  }
  passed.sort((a, b) => b.gain - a.gain);
  return { coins: [...coins.values()], kept, passed, picks: passed.slice(0, R.picks) };
}

// Compare with a second source. pairs: DexScreener pairs. Uses the deepest pool per coin.
export function deepest(pairs) {
  const best = {};
  for (const p of pairs || []) {
    const id = p.baseToken?.address, liq = num(p.liquidity?.usd) ?? 0;
    if (id && num(p.priceUsd) && (!best[id] || liq > best[id].liq)) best[id] = { liq, price: num(p.priceUsd) };
  }
  return best;
}
export const agrees = (a, b) => !!(a && b) && Math.abs(a - b) / a <= 0.1;

export function usd(n) {
  if (n == null) return '?';
  const v = Math.abs(n), s = n < 0 ? '-$' : '$';
  for (const [k, u] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) {
    if (v >= k * 0.9995) { const x = v / k; return s + (x >= 99.95 ? Math.round(x) : x.toFixed(1).replace(/\.0$/, '')) + u; }
  }
  return s + (v >= 100 ? Math.round(v) : v.toFixed(2));
}
export const pct = n => (n == null ? '?' : `${n > 0 ? '+' : ''}${Math.abs(n) >= 10 ? Math.round(n).toLocaleString('en-US') : n.toFixed(1)}%`);
export const age = m => (m == null ? '?' : m < 90 ? `${Math.round(m)} min` : m < 2880 ? `${Math.round(m / 60)} hours` : `${Math.round(m / 1440).toLocaleString('en-US')} days`);
