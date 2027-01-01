/* Room for the saves. A browser gives a web site about 5 MB for its saves (localStorage), shared by the game, its DEV page and the try-out page.
   A career and all the bests take a small part of that; the biggest saves are the drawings of your best flights (track.*, for the analysis page).
     SW.saveRoom.make(key, value, error)  a save failed: when that was for want of room, throws out drawings of flights, the biggest first, until
                                          it fits. True: saved. When there is still no room the player is told, once. A drawing never pushes
                                          out another. Nothing else is ever deleted: no career, best, competition or setting.
     SW.saveRoom.full(error)              was it for want of room? (not: saves blocked, as in some private windows)
     SW.saveRoom.keep()                   asks the browser not to clear this site's data by itself when the device runs low on space
   Uses: the DOM only. Used by: app/shared.js (store), modes/comp.js, services/clip-store.js, modes/career.js. Test: npm run save-room. */
'use strict';
(() => {
  const DRAWING = /^(dev:)?(groundhorny\.track\.)/;
  const full = e => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22);
  let told = false;

  function tell() {
    if (told) return;
    told = true;
    const box = document.createElement('div'),
      ok = document.createElement('button');
    box.id = 'noRoom';
    box.setAttribute('role', 'alert');
    box.style.cssText =
      'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;width:min(440px,92vw);box-sizing:border-box;padding:14px 16px;background:#fff8e6;color:#3a2c1c;border:2px solid #b3402e;border-radius:8px;font:500 16px/1.4 system-ui,sans-serif';
    box.append(
      'There is no room left to save. What you do from now on is lost when you close the game. Free some space on this device, then play on. Don\u2019t clear this site\u2019s data: your career is in it.'
    );
    ok.textContent = 'OK';
    ok.style.cssText =
      'display:block;margin:10px 0 0 auto;min-width:72px;min-height:44px;border:0;border-radius:6px;background:#b3402e;color:#fff;font:inherit;font-weight:700';
    ok.addEventListener('click', () => box.remove());
    box.append(ok);
    document.body.append(box);
  }

  function make(key, value, error) {
    if (!full(error)) return false;
    if (DRAWING.test(key)) return false;
    try {
      const drawings = Object.keys(localStorage)
        .filter(k => DRAWING.test(k))
        .sort((a, b) => localStorage.getItem(b).length - localStorage.getItem(a).length);
      for (const k of drawings) {
        localStorage.removeItem(k);
        try {
          localStorage.setItem(key, value);
          return true;
        } catch (e) {
          /* still too full: the next one */
        }
      }
    } catch (e) {
      /* saves blocked meanwhile */
    }
    tell();
    return false;
  }

  // (Firefox would put a question on screen, so it isn't asked)
  function keep() {
    if (navigator.storage && navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(() => {});
  }
  SW.saveRoom = { make, full, keep };
})();
