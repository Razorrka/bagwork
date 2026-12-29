# Bag Work

A one-button meme coin app. Fill the bag with live Solana meme coins, shake it, and it spits out up to five that are making holders the most money right now.

Open it in Safari, then Share > Add to Home Screen.

## How it picks

Coins come from Jupiter's live trending, most traded and organic lists. A coin has to pass every check:

- **Rug risk:** nobody can mint more or freeze wallets, top 10 wallets hold 35% or less, creator holds 10% or less
- **Big enough:** $25K+ in the pool, $25K+ traded and 100+ wallets trading in the last hour, at least 30 minutes old
- **Going up:** price up 5%+ in the last hour
- **Not fading:** more bought than sold in the last hour, and not down more than 3% in the last 5 minutes

Survivors are ranked by how many dollars their market cap grew in the last hour, which is the paper gain shared by holders. Prices are compared with DexScreener. If nothing passes, the bag stays empty.

The limits are at the top of `signals.js`. This shows what already happened. It does not predict prices.

## Run it

No build step: `python3 -m http.server`, then open http://localhost:8000. Tests: `npm test`.
