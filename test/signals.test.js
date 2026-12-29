import test from 'node:test';
import assert from 'node:assert/strict';
import { pick, normalize, rejection, paperGain, isMeme, deepest, agrees, usd, pct } from '../signals.js';

const now = Date.parse('2026-12-29T12:00:00Z');
const good = (o = {}) => ({
  id: 'A', launchpad: 'pump.fun', symbol: 'DOGGO', name: 'Doggo', usdPrice: 0.01, mcap: 1100000, liquidity: 90000, holderCount: 1000,
  firstPool: { createdAt: '2026-12-29T02:00:00Z' }, stats5m: { priceChange: 1 },
  stats1h: { priceChange: 10, buyVolume: 60000, sellVolume: 40000, numTraders: 500, numNetBuyers: 40 },
  audit: { mintAuthorityDisabled: true, freezeAuthorityDisabled: true, topHoldersPercentage: 18 }, ...o });
const why = o => rejection(normalize(good(o), now));

test('paper gain is growth in total value', () => {
  assert.equal(Math.round(paperGain(1100000, 10)), 100000);
  assert.equal(paperGain(1000, -100), null);
  assert.equal(Math.round(normalize(good(), now).gainPerHolder), 100);
});
test('each rule rejects', () => {
  assert.equal(why(), null);
  assert.equal(why({ audit: { mintAuthorityDisabled: true, topHoldersPercentage: 10 } }), 'rug');
  assert.equal(why({ audit: undefined }), 'rug');
  assert.equal(why({ audit: { ...good().audit, topHoldersPercentage: 60 } }), 'rug');
  assert.equal(why({ liquidity: 100 }), 'thin');
  assert.equal(why({ firstPool: { createdAt: '2026-12-29T11:50:00Z' } }), 'thin');
  assert.equal(why({ stats1h: { ...good().stats1h, priceChange: -4 } }), 'flat');
  assert.equal(why({ stats5m: { priceChange: -9 } }), 'fading');
  assert.equal(why({ stats5m: undefined }), 'fading');
  assert.equal(why({ stats1h: { ...good().stats1h, sellVolume: 70000 } }), 'fading');
});
test('pick dedupes, drops non-memes, ranks by dollars gained', () => {
  const r = pick([good(), good(), good({ id: 'B', mcap: 9e6 }), good({ id: 'C', symbol: 'USDC', tags: ['verified', 'stable'] }), good({ id: 'D', liquidity: 1 })], now);
  assert.deepEqual(r.picks.map(c => c.id), ['B', 'A']);
  assert.equal(r.coins.length, 3);
  assert.equal(r.kept.thin, 1);
  assert.equal(isMeme({ symbol: 'TSLAx', tags: ['xstocks'] }), false);
  assert.equal(isMeme({ symbol: 'XMR', tags: ['verified'] }), false);
  assert.equal(isMeme({ symbol: 'Bonk', tags: ['meme', 'verified'] }), true);
});
test('second source', () => {
  const p = (priceUsd, usd) => ({ baseToken: { address: 'A' }, priceUsd, liquidity: { usd } });
  assert.equal(deepest([p('1', 5), p('2', 50)]).A.price, 2);
  assert.ok(agrees(1, 1.05)); assert.ok(!agrees(1, 1.5)); assert.ok(!agrees(1, null));
});
test('formatting', () => {
  assert.equal(usd(412345), '$412K'); assert.equal(usd(1234567), '$1.2M'); assert.equal(usd(999999), '$1M'); assert.equal(usd(3.5), '$3.50');
  assert.equal(pct(38.2), '+38%'); assert.equal(pct(-2.34), '-2.3%');
});
