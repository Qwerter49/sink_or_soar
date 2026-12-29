/* The field notebook on a desktop screen (its looks: ui/journal.css): the book is scaled up to fill the window, and what doesn't fit on a page
   goes on the next one, turned with the buttons under it or the mouse wheel. Nothing in it scrolls. Phones are left as they are.
   A "leaf" is the part of a card that runs over into pages: it is laid out in columns, and a page is as many columns as it shows at once.
   Uses: the DOM only. Used by: index.html; ui/journal.css reads html.jBig, --j-z, --j-w and --j-h.
*/
'use strict';
(() => {
  const root = document.documentElement;
  // (a phone held sideways is wider than 900 but never this tall)
  const DESK = '(min-width: 900px) and (min-height: 520px)',
    BOOK = { w: 1200, h: 680, wMost: 1060, hMost: 600, most: 2.4 }, // the window the book is drawn for, and the book's own size, px
    WHEEL_MS = 350; // one flick of the wheel turns one page
  function size() {
    const big = !!matchMedia(DESK).matches,
      z = big ? Math.max(1, Math.min(innerWidth / BOOK.w, innerHeight / BOOK.h, BOOK.most)) : 1;
    root.classList.toggle('jBig', big);
    if (!big) return;
    root.style.setProperty('--j-z', z.toFixed(3));
    root.style.setProperty('--j-w', `${Math.floor(Math.min(BOOK.wMost, innerWidth / z - 110))}px`); // (room for the thumbs and tabs)
    root.style.setProperty('--j-h', `${Math.floor(Math.min(BOOK.hMost, innerHeight / z - 92))}px`);
  }
  size();
  addEventListener('resize', size);
  // (the tests' stand-in pages lay nothing out)
  const laysOut = typeof MutationObserver === 'function' && typeof ResizeObserver === 'function';
  if (!laysOut || typeof document.createElement('div').after !== 'function') return;

  const leaves = [...document.querySelectorAll('.jLeaf, #ccBody, #howtoBody, #boardList, .mpage:not([data-page="home"])')];
  const books = leaves.map(leaf => {
    leaf.classList.add('jLeaf');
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
    const shown = root.classList.contains('jBig') && leaf.offsetParent !== null && leaf.clientWidth > 0;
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
  let waiting = false;
  const watch = new MutationObserver(later);
  function later() {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => {
      waiting = false;
      books.forEach(fit);
      watch.takeRecords(); // (what fit() itself changed)
    });
  }
  for (const id of ['menu', 'pauseMenu', 'howto', 'result', 'hudSet', 'gfxSet', 'careerCard', 'board']) {
    const el = document.getElementById(id);
    if (el)
      watch.observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  }
  const sized = new ResizeObserver(later);
  for (const { leaf } of books) sized.observe(leaf);
  addEventListener('resize', later);
  if (document.fonts && document.fonts.ready instanceof Promise) document.fonts.ready.then(later);
})();
