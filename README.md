# Daily Pin

A daily lock-picking puzzle. Everyone gets the same five-pin lock each day (UK time).
Tap a pin to set its height (1–4), then turn the key. Each pin reports:

- **Set** (tangerine): right height
- **One off** (blue frame): one height away
- **Two or more off** (dashed)

You have 6 turns. The fewer you use, the bigger the payout from the £1,000,000 pot:

| Cracked on | Tier | Payout |
|---|---|---|
| Turn 1–2 | Kingpin | £1,000,000 |
| Turn 3 | Elite | £700,000 |
| Turn 4 | Specialist | £350,000 |
| Turn 5–6 | Rookie | £100,000 |
| Not cracked | Locked | £0 |

## How it's built

A plain static site with no build step and no server:

- `index.html`: the page
- `assets/style.css`: blueprint look (Oat Cream, Coffee Blue, Tangerine, deep ink for text)
- `assets/app.js`: the game. The daily lock is worked out from the UK date, and progress is saved in the browser (`localStorage`)

Open `index.html` in a browser to play locally.

## Publishing

GitHub Pages: Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`.

## Analytics

GoatCounter is ready but switched off. Create a Daily Pin site at goatcounter.com, put its code into the commented-out script at the bottom of `index.html`, and remove the comment markers.
