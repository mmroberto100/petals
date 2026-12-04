# petals

A small interactive card for phones: a sealed envelope, a cake whose candles you blow out, swipeable message pages with hidden hearts, optional music, and a download button that saves the whole card as one HTML file.

The messages are **encrypted** (AES-256-GCM). This repo and the live page only hold scrambled data; the key travels in the link after `#`, which browsers never send to the server. No key or a wrong key shows a sealed envelope and nothing else.

## Files

| Path | What it is |
|---|---|
| `src/template.html` | the card: layout, animations, unlock + download logic (no text content) |
| `src/fonts/` | Great Vibes + Cormorant Garamond (SIL Open Font License), embedded at build time |
| `build.mjs` | encrypts the content into `docs/index.html` and makes the QR |
| `content.example.mjs` | template for the messages |
| `docs/index.html` | the built page GitHub Pages serves |
| `private/` | **not in git**: `content.mjs` (messages), `music.mp3`, `key.txt`, `qr.png` |

## Use

1. Write the messages in `private/content.mjs` (created on the first build from `content.example.mjs`).
2. Optional song: `private/music.mp3` or `.m4a`. Songs over 3.5 MB are shrunk to AAC automatically.
3. Build: `node build.mjs`. It prints the live link and a local preview link.
4. Preview: `python3 -m http.server -d docs 8765`, then open the printed `http://localhost:8765/#k=…` link.
5. Publish: `./publish.sh` (build + commit + push). GitHub Pages refreshes in about a minute.

`private/qr.png` opens the card. The key stays the same between builds, so the QR keeps working after you edit messages. `node build.mjs --new-key` makes a new key, and every older QR or link stops working.

Needs Node 18+ and, for the QR image, [uv](https://docs.astral.sh/uv/) (`uvx segno`). No npm packages.

## Good to know

- Whoever has the QR or link can open the card. Once opened, the phone remembers it.
- `public.pageTitle` and `public.lockText` in `content.mjs` are the only texts visible without the key.
- The downloaded keepsake is unlocked: it opens without the QR. On iPhone the Files preview doesn't run JavaScript, so it shows a static version with every message (no animation or music). On Android and computers the full card plays.
- `private/` is the only copy of your messages and key. Back it up.
