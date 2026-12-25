/* Keeps Ultra graphics (src/render/ultra/) out of the editor. Ultra makes its own trees and grass once, when a site is built, so it would go on
   showing the site as it was before your changes. index.html loads Ultra through SW_ULTRA; here that does nothing and can't be replaced, and
   the game then offers High and Low, as on a computer that can't do Ultra.
   The editor also needs its site built as soon as the page is there, not at the first launch: SW_LIVE_MENU (index.html).
   Must load before any game script. Uses: nothing. Used by: editor/page.mjs. */
window.SW_LIVE_MENU = true;
Object.defineProperty(window, 'SW_ULTRA', { value() {}, writable: false });
