/* The field notebook's pages (its looks: ui/journal.css): nothing in the book scrolls. What doesn't fit on a page goes on the next one, turned
   with the buttons under it, a swipe or the mouse wheel. On a desktop the book is also scaled up to fill the window.
   A "leaf" is the part of a card that runs over into pages: it is laid out in columns, and a page is as many columns as it shows at once.
   The main menu and pause are one page each, drawn smaller where a small screen needs it.
   Uses: the DOM only. Used by: index.html; ui/journal.css reads html.jBook, html.jBig, --j-z, --j-w and --j-h.
*/
'use strict';
(() => {
  const root = document.documentElement;
  // (a phone held sideways is wider than 900 but never this tall)
  const DESK = '(min-width: 900px) and (min-height: 520px)',
    BOOK = { w: 1200, h: 680, wMost: 1060, hMost: 600, most: 2.4 }, // the window the book is drawn for, and the book's own size, px
    WHEEL_MS = 350, // one flick of the wheel turns one page
    SWIPE_PX = 45; // and this far across with a finger does
  function size() {
    const big = !!matchMedia(DESK).matches,
      z = big ? Math.max(1, Math.min(innerWidth / BOOK.w, innerHeight / BOOK.h, BOOK.most)) : 1;
    root.classList.toggle('jBig', big);
    if (!big) return;
    root.style.setProperty('--j-z', z.toFixed(3));
    root.style.setProperty('--j-w', `${Math.floor(Math.min(BOOK.wMost, innerWidth / z - 96))}px`); // (room for the tabs)
    root.style.setProperty('--j-h', `${Math.floor(Math.min(BOOK.hMost, innerHeight / z - 44))}px`);
  }
  size();
  addEventListener('resize', size);
  // (the tests' stand-in pages lay nothing out)
  const laysOut = typeof MutationObserver === 'function' && typeof ResizeObserver === 'function';
  if (!laysOut || typeof document.createElement('div').after !== 'function') return;

  const leaves = [...document.querySelectorAll('.jLeaf, #ccBody, #howtoBody, #boardList, .mpage:not([data-page="home"])')];
  const books = leaves.map(leaf => {
    leaf.classList.add('jLeaf');
    let from = null;
    leaf.addEventListener('touchstart', e => (from = e.touches.length === 1 ? e.touches[0] : null), { passive: true });
    leaf.addEventListener(
      'touchend',
      e => {
        if (!from) return;
        const dx = e.changedTouches[0].clientX - from.clientX,
          dy = e.changedTouches[0].clientY - from.clientY;
        from = null;
        const book = books.find(b => b.leaf === leaf);
        if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 1.5 * Math.abs(dy)) turn(book, book.page - Math.sign(dx));
      },
      { passive: true }
    );
    const bar = document.createElement('div');
    bar.className = 'jTurn';
    bar.hidden = true;
    bar.innerHTML =
      '<button type="button" class="btn ghost">‹ TURN BACK</button><span></span><button type="button" class="btn ghost">TURN OVER ›</button>';
    leaf.after(bar);
    const [back, on] = bar.querySelectorAll('button'),
      book = { leaf, bar, back, on, words: bar.querySelector('span'), page: 0, pages: 1, shown: false, turned: 0 };
    back.addEventListener('click', () => turn(book, book.page - 1));
    on.addEventListener('click', () => turn(book, book.page + 1));
    // (focus and scrollIntoView move a leaf to what they look for: settle on the page that holds it)
    leaf.addEventListener('scroll', () => {
      const step = stepOf(leaf),
        at = leaf.scrollLeft,
        here = Math.min(book.page * step, leaf.scrollWidth - leaf.clientWidth); // (the last page can stop a few px short)
      if (step > 0 && Math.abs(at - here) > 6) turn(book, at > here ? Math.ceil((at - 6) / step) : Math.floor((at + 6) / step));
    });
    leaf.addEventListener(
      'wheel',
      e => {
        if (book.pages < 2 || !e.deltaY || e.timeStamp - book.turned < WHEEL_MS) return;
        book.turned = e.timeStamp;
        turn(book, book.page + Math.sign(e.deltaY));
      },
      { passive: true }
    );
    return book;
  });
  const gapOf = leaf => parseFloat(getComputedStyle(leaf).columnGap) || 0;
  const stepOf = leaf => leaf.clientWidth + gapOf(leaf);
  function turn(book, page) {
    book.page = Math.max(0, Math.min(page, book.pages - 1));
    book.leaf.scrollLeft = book.page * stepOf(book.leaf);
    book.words.textContent = `PAGE ${book.page + 1} OF ${book.pages}`;
    book.back.disabled = book.page === 0;
    book.on.disabled = book.page === book.pages - 1;
  }
  // How many pages each leaf in view runs to
  function fit(book) {
    const { leaf, bar } = book;
    for (const pad of leaf.querySelectorAll(':scope > .jPad')) pad.remove();
    const shown = leaf.offsetParent !== null && leaf.clientWidth > 0;
    if (!shown) {
      book.shown = false;
      bar.hidden = true;
      return;
    }
    if (!book.shown) book.page = 0; // (opened anew: its first page)
    book.shown = true;
    bar.hidden = true; // (measured with the whole height first)
    const count = () => {
      const columns = parseInt(getComputedStyle(leaf).columnCount) || 1,
        gap = gapOf(leaf),
        width = (leaf.clientWidth - gap * (columns - 1)) / columns;
      return { columns, filled: Math.max(1, Math.round((leaf.scrollWidth + gap) / (width + gap))) };
    };
    let { columns, filled } = count();
    if (filled > columns) {
      bar.hidden = false; // (the bar takes some height)
      ({ columns, filled } = count());
      // (blank columns, so that the last page doesn't show the one before again)
      for (let i = filled; i % columns; i++) {
        const pad = document.createElement('i');
        pad.className = 'jPad';
        leaf.append(pad);
      }
    }
    book.pages = Math.ceil(filled / columns);
    turn(book, book.page);
  }
  // A card (or the main menu's page) whose fixed parts don't fit a small screen is drawn smaller
  const squeezed = [...document.querySelectorAll('#menuCard > .mpage[data-page="home"], .overlay > .card')];
  function squeeze(el) {
    el.style.zoom = '';
    if (root.classList.contains('jBig') || el.offsetParent === null || el.id === 'rackHome' || el.closest('#menu.rackOpen')) return;
    for (let z = 1, i = 0; i < 3 && el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0; i++) {
      z = Math.max(0.55, (z * el.clientHeight) / el.scrollHeight);
      el.style.zoom = z.toFixed(3);
    }
  }
  root.classList.add('jBook');
  let waiting = false;
  const watch = new MutationObserver(later);
  function later() {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      squeezed.forEach(squeeze);
      books.forEach(fit);
      watch.takeRecords(); // (what fit() itself changed)
    });
  }
  for (const id of ['menu', 'pauseMenu', 'howto', 'result', 'hudSet', 'gfxSet', 'careerCard', 'board', 'devScreen']) {
    const el = document.getElementById(id);
    if (el)
      watch.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  }
  const sized = new ResizeObserver(later);
  for (const { leaf } of books) sized.observe(leaf);
  addEventListener('resize', later);
  if (document.fonts && document.fonts.ready instanceof Promise) document.fonts.ready.then(later);
})();
