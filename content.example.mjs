// ─────────────────────────────────────────────────────────────────────────────
//  All the text of the card. Write between the backticks ` `.
//  Normal line breaks work. A blank line starts a new paragraph.
//  Leave a field as `` (empty) to hide it.
//
//  This file is a template. The real one is private/content.mjs: it is never
//  pushed to GitHub and is encrypted into docs/index.html by `node build.mjs`.
// ─────────────────────────────────────────────────────────────────────────────

export default {
  // ⚠️ PUBLIC: shown WITHOUT the QR and readable in the public repo.
  public: {
    lang: 'es',          // language of your messages: 'es' Spanish, 'en' English
    pageTitle: `♡`,      // browser tab title
    lockText: ``,        // optional text under the sealed envelope when the QR is wrong/missing
  },

  // Everything below is encrypted. Only the right QR opens it.

  envelope: {
    to: `«ENVELOPE TEXT»`,                    // above the sealed envelope (e.g. their name)
  },

  cake: {
    candles: 5,                               // 1 – 24
    text: `«TEXT ABOVE THE CAKE»`,
    after: `«TEXT WHEN ALL CANDLES ARE OUT»`,
  },

  // One page per message, swiped in order. Add or remove pages freely.
  pages: [
    { title: `«TITLE 1»`, text: `«MESSAGE 1»` },
    { title: `«TITLE 2»`, text: `«MESSAGE 2»` },
    { title: `«TITLE 3»`, text: `«MESSAGE 3»` },
  ],

  // Little hearts hidden on the pages. `page` = which page it hides on (1 = first).
  surprises: [
    { page: 1, text: `«SURPRISE 1»` },
    { page: 2, text: `«SURPRISE 2»` },
    { page: 3, text: `«SURPRISE 3»` },
  ],

  // Last page (it also holds the download + replay buttons).
  final: {
    title: `«FINAL TITLE»`,
    text: `«FINAL MESSAGE»`,
  },

  // Optional words next to the download / replay icons. Empty = icon only.
  ui: {
    downloadLabel: ``,
    replayLabel: ``,
  },

  // Put your song at private/music.mp3 (or .m4a). No file = no music.
  music: { loop: true, volume: 0.8 },

  // Name of the file they get when they tap download.
  downloadFileName: `card.html`,
};
