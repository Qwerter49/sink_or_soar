/* The people who talk to you: a card with their face, on which their words type themselves out, with a little voice. Short pages, so that
   nothing scrolls. A tap on the card, or the button, shows the rest of a page at once; the button then goes on.
     SW.talk.show(pages, done)   say them now. pages: [{ who (a key of PEOPLE), text, html (a picture under the words), button, act,
                                 other: [words, act, ends (true: the rest is left unsaid)] }]. done: after the last
     SW.talk.queue(pages, done)  say them when no other card is up (flush)
     SW.talk.aside(pages)    the same, but not when somebody else already waits: small talk
     SW.talk.flush()             show what waits, if nothing lies over the screen
     SW.talk.clear()             forget what waits
   What they say: ui/talk-words.js. The card itself is career mode's (ui/career-ui.js), so a controller and the notebook's looks work on it.
   Uses: ui/career-ui.js, audio/sound-engine.js (beep). Used by: ui/career-ui.js, ui/menus.js, ui/setup-area.js, ui/talk-words.js. */
'use strict';
SW.talk = (() => {
  const LETTER_MS = 22,
    VOICE_EVERY = 3, // letters to a sound
    INK = '#2b2118';
  // A face, 120 x 120: shirt and skin, what lies behind the head (hair), and what goes on top (more)
  const face = (skin, shirt, behind, more) =>
    `<svg class="talkFace" viewBox="0 0 120 120" aria-hidden="true"><rect width="120" height="120" rx="8" fill="#cdbd94"/>${behind}
    <path d="M18 120Q22 88 60 88T102 120Z" fill="${shirt}" stroke="${INK}" stroke-width="2.5"/><path d="M50 78V92Q60 98 70 92V78Z" fill="${skin}"/>
    <ellipse cx="60" cy="56" rx="27" ry="31" fill="${skin}" stroke="${INK}" stroke-width="2.5"/><g fill="${INK}"><circle cx="49" cy="53" r="3"/><circle cx="71" cy="53" r="3"/></g>
    <path d="M60 56L57 66H62" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><ellipse class="talkMouth" cx="60" cy="74" rx="7" ry="2" fill="#5a2a1e"/>${more}</svg>`;
  const line = (d, color, width = 2.5, fill = 'none') =>
    `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const filled = (d, color) => line(d, INK, 2.5, color);

  // pitch: of the voice, Hz
  const PEOPLE = {
    dusty: {
      name: 'Dusty',
      role: 'Hill instructor',
      pitch: 210,
      face: () =>
        face(
          '#d79f76',
          '#7d8a4a',
          filled('M30 40Q22 80 28 104L44 96L40 60ZM90 40Q98 80 92 104L76 96L80 60Z', '#8d7456'),
          filled('M31 46Q32 20 60 22T89 46Q76 34 60 36T31 46Z', '#8d7456') +
            line('M33 40Q60 30 87 40', '#c0502c', 6) +
            `<g fill="#d9902f" fill-opacity=".5" stroke="${INK}" stroke-width="2.5"><circle cx="48" cy="54" r="9"/><circle cx="72" cy="54" r="9"/></g>` +
            line('M57 53Q60 50 63 53', INK) +
            filled('M36 66Q38 98 60 100T84 66Q74 72 68 69Q60 66 52 69Q46 72 36 66Z', '#a58a68') +
            `<ellipse class="talkMouth" cx="60" cy="76" rx="7" ry="2" fill="#5a2a1e"/>`
        )
    },
    jordan: {
      name: 'Jordan',
      role: 'Aerotow instructor',
      pitch: 250,
      face: () =>
        face(
          '#a87352',
          '#4a5f8a',
          '',
          filled('M32 46Q30 20 60 21T88 46L82 38Q60 30 38 38Z', '#2a1c14') +
            filled('M31 38Q34 16 60 16T89 38Q60 30 31 38Z', '#d8662c') +
            line('M31 40Q24 54 30 66', INK, 4) +
            filled('M24 54h10v18h-10Z', '#33302c') +
            line('M30 72Q36 84 50 80', INK) +
            line('M43 46L55 45M65 45L77 46', INK)
        )
    },
    willie: {
      name: 'Willie',
      role: 'Meet director',
      pitch: 130,
      face: () =>
        face(
          '#c98f68',
          '#a8432a',
          '',
          filled('M32 38Q34 14 60 16T88 38Z', '#3c5a7a') +
            filled('M30 38H96Q92 46 70 42H30Z', '#2d4560') +
            filled('M40 68Q50 62 60 68Q70 62 80 68Q76 78 64 72H56Q44 78 40 68Z', '#6a6a66') +
            line('M42 45L54 47M78 45L66 47', INK, 3)
        )
    },
    roxy: {
      name: 'Roxy',
      role: 'Your wingman mentor',
      pitch: 330,
      face: () =>
        face(
          '#b9805a',
          '#2f7d7a',
          filled('M82 36Q108 40 100 84Q96 66 82 60Z', '#3a2418') + filled('M31 52Q26 20 60 20T89 52L84 76H36Z', '#3a2418'),
          filled('M34 44Q40 26 60 28T86 44Q68 36 58 38T34 44Z', '#3a2418') +
            line('M41 46Q48 42 55 46M65 46Q72 42 79 46', INK) +
            `<g fill="#8a4f34"><circle cx="43" cy="63" r="1.5"/><circle cx="48" cy="66" r="1.5"/><circle cx="77" cy="63" r="1.5"/><circle cx="72" cy="66" r="1.5"/></g>`
        )
    },
    suki: {
      name: 'Suki',
      role: 'New pilot, like you',
      pitch: 370,
      face: () =>
        face(
          '#e8b88c',
          '#5aa85a',
          filled('M33 46Q28 70 36 82L46 78V54ZM87 46Q92 70 84 82L74 78V54Z', '#1c1418'),
          filled('M31 44Q30 14 60 14T89 44Q60 33 31 44Z', '#f2c230') +
            line('M33 46Q38 72 54 86M87 46Q82 72 66 86', INK, 2) +
            line('M43 44Q49 40 55 43M65 43Q71 40 77 44', INK, 2.5) +
            '<g fill="#d98a6a" fill-opacity=".6"><circle cx="43" cy="65" r="4"/><circle cx="77" cy="65" r="4"/></g>'
        )
    },
    joe: {
      name: 'Joe',
      role: 'Leader of the aerobatics crew',
      pitch: 165,
      face: () =>
        face(
          '#e0ac84',
          '#33302c',
          '',
          filled('M34 40L36 18L46 30L52 10L62 28L74 12L76 30L88 22L86 42Q60 30 34 40Z', '#d8b23c') +
            line('M32 40Q60 30 88 40', INK, 5) +
            `<g fill="#7fb4c8" stroke="${INK}" stroke-width="2.5"><rect x="40" y="30" width="17" height="11" rx="5"/><rect x="63" y="30" width="17" height="11" rx="5"/></g>` +
            line('M82 60L76 70', '#8a4f34', 3) +
            line('M44 47L55 45M65 45L76 47', INK, 3)
        )
    },
    lena: {
      name: 'Lena',
      role: 'Pilot and guide from Mürren',
      pitch: 290,
      face: () =>
        face(
          '#e3b08c',
          '#b5322c',
          filled('M31 50Q26 20 60 20T89 50L90 70L82 70L84 40H36L38 70L30 70Z', '#c99a4b') +
            filled('M30 66Q24 84 30 104L38 102Q36 82 39 68ZM90 66Q96 84 90 104L82 102Q84 82 81 68Z', '#c99a4b'),
          filled('M33 42Q34 16 60 16T87 42Q60 32 33 42Z', '#f1ece0') +
            line('M33 41Q60 31 87 41', '#b5322c', 6) +
            `<circle cx="60" cy="13" r="6" fill="#b5322c" stroke="${INK}" stroke-width="2.5"/>` +
            line('M42 47Q48 43 55 46M65 46Q72 43 78 47', INK) +
            `<g fill="#d9826a" fill-opacity=".55"><circle cx="43" cy="65" r="5"/><circle cx="77" cy="65" r="5"/></g>`
        )
    },
    cody: {
      name: 'Cody',
      role: 'Desert pilot, Moab',
      pitch: 210,
      face: () =>
        face(
          '#b87a52',
          '#a8452c',
          '',
          filled('M20 42Q60 26 100 42Q92 48 60 44Q28 48 20 42ZM38 38Q38 16 60 18T82 38Q60 32 38 38Z', '#d9c08c') +
            line('M38 37Q60 31 82 37', '#7a3a22', 5) +
            line('M43 52Q49 49 55 52M65 52Q71 49 77 52', INK) +
            line('M46 76Q60 84 74 76', INK, 4)
        )
    },
    lupe: {
      name: 'Lupe',
      role: 'Instructor, Valle de Bravo',
      pitch: 275,
      face: () =>
        face(
          '#a86c48',
          '#2f6f8f',
          filled('M32 50Q26 20 60 20T88 50L86 64H34Z', '#1f1613') + filled('M84 56Q98 70 92 102Q86 110 80 102Q86 80 78 66Z', '#1f1613'),
          filled('M34 44Q34 18 60 18T86 44Q60 36 34 44Z', '#e8e2d2') +
            filled('M30 44Q60 32 90 44Q60 52 30 44Z', '#c8452f') +
            line('M42 52Q48 48 55 51M65 51Q72 48 78 52', INK) +
            `<circle cx="88" cy="98" r="4" fill="#c8452f" stroke="${INK}" stroke-width="2"/>`
        )
    },
    nives: {
      name: 'Nives',
      role: 'Guide from Campitello, Dolomites',
      pitch: 265,
      face: () =>
        face(
          '#dca27c',
          '#3d6b4a',
          filled('M32 48Q28 18 60 18T88 48L90 84L80 88L83 46H37L40 88L30 84Z', '#8f8a86'),
          filled('M32 42Q38 12 64 14T88 40Q60 34 32 42Z', '#3d4f45') +
            line('M32 42Q60 34 89 40', '#a33a2c', 5) +
            line('M80 20L92 4', '#e9e4d6', 4) +
            line('M42 49Q48 45 55 48M65 48Q72 45 78 49', INK) +
            `<g fill="#cf7a5c" fill-opacity=".5"><circle cx="43" cy="66" r="5"/><circle cx="77" cy="66" r="5"/></g>`
        )
    },
    bia: {
      name: 'Bia',
      role: 'Pilot from São Conrado, Rio',
      pitch: 310,
      face: () =>
        face(
          '#9c6444',
          '#e0a526',
          filled('M28 62Q16 40 32 24Q46 8 64 12Q92 10 96 36Q106 56 94 74Q98 92 84 98L36 98Q22 90 28 62Z', '#2b1a12'),
          filled('M33 46Q32 22 60 22T87 46Q74 36 60 38T33 46Z', '#2b1a12') +
            line('M34 39Q60 26 86 39', '#1f8f6a', 6) +
            line('M42 47Q48 43 55 46M65 46Q72 43 78 47', INK) +
            `<g fill="#e0a526" stroke="${INK}" stroke-width="2"><circle cx="32" cy="70" r="4"/><circle cx="88" cy="70" r="4"/></g>`
        )
    },
    bev: {
      name: 'Bev',
      role: 'Flatland pilot, Florida',
      pitch: 240,
      face: () =>
        face(
          '#c99070',
          '#3f7f8f',
          filled('M32 46Q28 68 36 78L44 66ZM88 46Q92 68 84 78L76 66Z', '#b9b4aa'),
          filled('M34 42Q36 22 60 22T86 42Z', '#e6d5a8') +
            filled('M14 42Q60 28 106 42Q100 50 60 45T14 42Z', '#d9c48c') +
            line('M36 36Q60 28 84 36', '#3f7f8f', 5) +
            line('M42 48Q48 45 54 48M66 48Q72 45 78 48', INK) +
            line('M38 66Q42 70 46 68M74 68Q78 70 82 66', '#8a4f34', 2)
        )
    },
    greg: {
      name: 'Greg',
      role: 'Cross-country pilot',
      pitch: 180,
      face: () =>
        face(
          '#8d5c3e',
          '#d8d2c0',
          '',
          filled('M33 48Q30 22 60 23T87 48Q80 34 60 34T33 48Z', '#1f1712') +
            filled('M37 48H57L54 60Q46 64 40 58ZM63 48H83L80 58Q74 64 66 60Z', '#26343c') +
            line('M57 50H63M37 49L32 46M83 49L88 46', INK) +
            line('M44 74Q48 88 60 88T76 74', '#1f1712', 5)
        )
    }
  };

  let waiting = [], // [{ pages, done }]
    timer = 0;
  const still = () => {
    clearInterval(timer);
    timer = 0;
    const svg = $('ccBody').querySelector('.talkFace');
    if (svg) svg.classList.remove('talking');
  };
  // Type the page's words. The ones still to come are there already, unseen, so that nothing moves as they appear
  function type(who, text) {
    still();
    const body = $('ccBody'),
      said = body.querySelector('.talkSaid'),
      rest = body.querySelector('.talkRest'),
      svg = body.querySelector('.talkFace');
    if (!said || !rest) return;
    let at = 0;
    const put = n => {
      said.textContent = text.slice(0, n);
      rest.textContent = text.slice(n);
    };
    if (svg) svg.classList.add('talking');
    timer = setInterval(() => {
      if (!SW.careerUi.open() || !said.parentElement) return still();
      put(++at);
      if (at % VOICE_EVERY === 1 && /\S/.test(text[at - 1] || ''))
        SW.audio.beep(PEOPLE[who].pitch * (0.92 + 0.16 * Math.random()), 0.05, 0.05, 'square');
      if (at >= text.length) still();
    }, LETTER_MS);
    finish = () => {
      if (!timer) return false;
      put(text.length);
      still();
      return true;
    };
  }
  let finish = () => false;
  $('ccBody').addEventListener('click', () => finish());

  function show(pages, done, at = 0) {
    const page = pages[at];
    if (!page) return;
    const who = PEOPLE[page.who],
      last = at === pages.length - 1,
      words = escHtml(page.text);
    SW.audio.init(); // (a press got us here, mostly)
    // A button of the page: act is its own to do
    // end: the button leaves the rest of the pages unsaid (SKIP), at the first press
    const next = (act, end) => {
      if (finish() && !end) return;
      if (end) still();
      if (act) act();
      if (!last && !end) return show(pages, done, at + 1);
      // (straight on to what waits: closing first would show what lies under for a moment)
      const then = !done && waiting.shift();
      if (then) return show(then.pages, then.done);
      SW.careerUi.close();
      if (done) done();
    };
    SW.careerUi.show({
      tag: who.role,
      title: who.name,
      goal: '',
      html: `<div class="talk">${who.face()}<p class="lede"><span class="talkSaid"></span><span class="talkRest">${words}</span></p></div>${page.html || ''}`,
      buttons: [
        [page.button || (last ? 'GOT IT' : 'NEXT'), () => next(page.act)],
        ...(page.other ? [[page.other[0], () => next(page.other[1], page.other[2]), true]] : [])
      ]
    });
    type(page.who, page.text);
  }
  function flush() {
    if (!waiting.length || SW.careerUi.open()) return;
    const { pages, done } = waiting.shift();
    show(pages, done);
  }
  return {
    PEOPLE,
    ART: { face, line, filled, INK }, // to draw more of them (ui/rival-words.js)
    show,
    queue(pages, done) {
      if (pages.length) waiting.push({ pages, done });
    },
    // ...only when nobody else is waiting to say something
    aside(pages) {
      if (waiting.length) return false;
      this.queue(pages);
      return true;
    },
    flush,
    clear: () => (waiting = [])
  };
})();
