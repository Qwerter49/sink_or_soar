/* Checks src/app/dev-site.js: the dev copy of the web site (/dev/) must never read, change or clear what the main game saved.
   Runs the script against a small stand-in for a browser page. Run: npm run dev-site. No packages needed. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const code = fs.readFileSync(path.join(__dirname, '../src/app/dev-site.js'), 'utf8');
let failed = 0,
  count = 0;
const check = (what, ok) => {
  count++;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};

/* A browser's Storage keeps its entries as its own properties and its methods on the prototype. */
class FakeStorage {
  getItem(k) {
    return Object.hasOwn(this, k) ? this[k] : null;
  }
  setItem(k, v) {
    this[k] = String(v);
  }
  removeItem(k) {
    delete this[k];
  }
  key(i) {
    return Object.keys(this)[i] ?? null;
  }
}

/* Opens a page at an address, with these saves in the browser, and runs dev-site.js in it. */
function open(pathname, real) {
  const title = { added: '', append: el => (title.added += el.textContent) },
    manifest = { href: 'https://site/src/icons/manifest.webmanifest' },
    ready = [];
  const page = {
    location: { pathname },
    document: {
      title: 'Sink or Soar',
      querySelector: q => (q === '#menu h1' ? title : manifest),
      createElement: () => ({ style: {} }),
      addEventListener: (_, f) => ready.push(f)
    }
  };
  page.window = page;
  // As in a browser: a read-only property of the window that a script may still redefine.
  Object.defineProperty(page, 'localStorage', { get: () => real, configurable: true });
  vm.runInNewContext(code, page);
  ready.forEach(f => f());
  return { ls: page.localStorage, page, title, manifest };
}

const saves = new FakeStorage();
saves.setItem('groundhorny.steer', 'touch');
saves.setItem('groundhorny.best.lookout', '900');
saves.setItem('comp.v1', '{"days":[{}]}');
const before = JSON.stringify(saves);

const main = open('/sink_or_soar/', saves);
check("main: storage is the browser's own", main.ls === saves);
check(
  'main: name, title and manifest untouched',
  !main.title.added && main.page.document.title === 'Sink or Soar' && !/dev/.test(main.manifest.href)
);
check('no pathname (test harness): does nothing', open(undefined, saves).ls === saves);

for (const address of ['/sink_or_soar/dev/', '/sink_or_soar/dev/index.html'])
  check(`${address}: storage is kept apart`, open(address, saves).ls !== saves);

const { ls, page, title, manifest } = open('/sink_or_soar/dev/', saves);
check(
  'dev: sees none of the main saves',
  ls.length === 0 && ls.getItem('groundhorny.steer') === null && Object.keys(ls).length === 0 && ls.key(0) === null
);
ls.setItem('groundhorny.steer', 'tilt');
ls.setItem('groundhorny.best.lookout', 5);
check(
  'dev: reads back what it saved',
  ls.getItem('groundhorny.steer') === 'tilt' && ls.getItem('groundhorny.best.lookout') === '5' && ls.length === 2
);
check('dev: key(i) gives plain names', ls.key(0) === 'groundhorny.steer' && ls.key(2) === null);
check('dev: Object.keys gives plain names', Object.keys(ls).join() === 'groundhorny.steer,groundhorny.best.lookout');
check(
  'main saves unchanged by dev writes',
  saves.getItem('groundhorny.steer') === 'touch' && saves.getItem('groundhorny.best.lookout') === '900'
);
check("main's own scans skip dev keys", !Object.keys(saves).some(k => k.startsWith('dev:') && /^(groundhorny\.|comp\.)/.test(k)));
Object.keys(ls)
  .filter(k => k.startsWith('groundhorny.best.'))
  .forEach(k => ls.removeItem(k));
check(
  'dev: clearing its bests leaves the main bests',
  ls.getItem('groundhorny.best.lookout') === null && saves.getItem('groundhorny.best.lookout') === '900'
);
ls.clear();
check('dev: clear() leaves the main saves exactly as they were', ls.length === 0 && JSON.stringify(saves) === before);
check(
  'dev: marked DEV on the menu, in the title and in the manifest',
  title.added === ' DEV' && page.document.title === 'Sink or Soar DEV' && /manifest-dev\.webmanifest$/.test(manifest.href)
);

// The copy without the Arcade: apart from the main game and from dev.
{
  const other = open('/sink_or_soar/no-arcade/', saves);
  other.ls.setItem('groundhorny.steer', 'tilt');
  const dev = open('/sink_or_soar/dev/', saves).ls;
  check('no-arcade: its saves reach neither main nor dev', saves.getItem('groundhorny.steer') === 'touch' && dev.length === 0);
  check('no-arcade: reads back what it saved', open('/sink_or_soar/no-arcade/', saves).ls.getItem('groundhorny.steer') === 'tilt');
  check(
    'no-arcade: marked on the menu, in the title and in the manifest',
    other.title.added === ' NO ARCADE' &&
      other.page.document.title === 'Sink or Soar NO ARCADE' &&
      /manifest-no-arcade\.webmanifest$/.test(other.manifest.href)
  );
  other.ls.clear();
  check('no-arcade: clear() leaves the main saves exactly as they were', JSON.stringify(saves) === before);
}

console.log(failed ? `${failed} of ${count} FAILED` : `all ${count} checks pass`);
process.exit(failed ? 1 : 0);
