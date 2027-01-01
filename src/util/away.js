/* Work away from the page: SW.away.run(job, ...args) runs a function in a worker, a second thread of the browser, while the page does something else, and
   resolves with what it returns. Used while a map is on its way (world/world-files.js): a phone has the map unpacked and some pictures worked out by the time
   the last file arrives.
     job     is sent as text, so it may use only its arguments. The first one is a set of tools: clamp, lerp, smooth, hash and makeRand (util/util.js)
             and unpack (util/unpack.js). Plain numbers, text, lists and typed arrays only, in and out.
     done()  lets the workers go, once nothing is under way.
   It fails (rejects) where the browser has no workers: whoever asks must be able to do the work on the page too.
   Uses: util/util.js, util/unpack.js. Used by: world/world-files.js, world/worlds/rock-face.js, render/cloud-puffs.js. */
(function () {
  'use strict';
  const WORKERS = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1)); // (one processor core stays for the page)
  const { clamp, lerp, smooth, hash, makeRand } = SW.util;
  // What a worker runs: one job after another. The arrays in an answer are handed over, not copied.
  function atWork(tools) {
    self.onmessage = ({ data: { job, args } }) => {
      try {
        const made = new Function(`return (${job})`)()(tools, ...args),
          arrays = new Set();
        (function collect(v) {
          if (ArrayBuffer.isView(v)) arrays.add(v.buffer);
          else if (v && typeof v === 'object' && !(Array.isArray(v) && typeof v[0] === 'number')) Object.values(v).forEach(collect);
        })(made);
        self.postMessage({ made }, [...arrays]);
      } catch (e) {
        self.postMessage({ error: String(e) });
      }
    };
  }
  const text = () => `'use strict';
${hash}
${makeRand}
const clamp = ${clamp}, lerp = ${lerp}, smooth = ${smooth};
(${atWork})({ clamp, lerp, smooth, hash, makeRand, unpack: (${SW.unpacker})() });`;

  let workers = []; // { worker, at: the job it is doing, or null }
  const queue = []; // jobs that wait for a worker: { job, args, done, failed }
  function next(one) {
    one.at = queue.shift() || null;
    if (one.at) one.worker.postMessage({ job: one.at.job, args: one.at.args });
  }
  function finish(one, error, made) {
    const { done, failed } = one.at;
    next(one);
    if (error) failed(new Error(error));
    else done(made);
  }
  function hire() {
    const url = URL.createObjectURL(new Blob([text()], { type: 'text/javascript' }));
    for (let i = 0; i < WORKERS; i++) {
      const one = { worker: new Worker(url), at: null };
      one.worker.onmessage = ({ data: { made, error } }) => finish(one, error, made);
      one.worker.onerror = e => one.at && finish(one, e.message || 'the worker did not start');
      workers.push(one);
    }
  }
  SW.away = {
    async run(job, ...args) {
      if (!workers.length) hire();
      return new Promise((done, failed) => {
        queue.push({ job: String(job), args, done, failed });
        const idle = workers.find(w => !w.at);
        if (idle) next(idle);
      });
    },
    done() {
      if (workers.some(w => w.at)) return;
      for (const { worker } of workers) worker.terminate();
      workers = [];
    }
  };
})();
