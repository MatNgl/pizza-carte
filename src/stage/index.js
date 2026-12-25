// Public entry point of the 3D stage. See docs/CONTRACT.md.
// The heavy part (three + scene) lives in ./core.js and is loaded on demand,
// so importing this file costs almost nothing to the page.
//
// Nothing here ever throws: when WebGL is missing or something breaks, an
// 'error' event is emitted ({ code, message }) and every method is a no-op.

const EVENTS = ['progress', 'phase', 'settled', 'hover', 'zoom', 'error', 'restored'];

function hasWebGL2() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function createPizzaStage(canvas, opts = {}) {
  const listeners = new Map(EVENTS.map((e) => [e, new Set()]));
  let lastError = null;
  let core = null;
  let disposed = false;

  const emit = (event, payload) => {
    if (disposed) return;
    if (event === 'error') lastError = payload;
    for (const cb of [...(listeners.get(event) ?? [])]) {
      try { cb(payload); } catch (e) { console.error(e); }
    }
  };
  const fail = (code, e) => emit('error', { code, message: String(e?.message ?? e) });

  const loading = (async () => {
    await null; // let the caller subscribe first
    if (!canvas || !hasWebGL2()) { fail('webgl', 'WebGL 2 indisponible'); return null; }
    try {
      const { createCore } = await import('./core.js');
      if (disposed) return null;
      core = await createCore(canvas, opts, emit);
      if (disposed) { core.dispose(); core = null; }
      return core;
    } catch (e) {
      fail('init', e);
      return null;
    }
  })();

  // Calls made before the core is there are kept in order.
  const call = (name) => async (...args) => {
    const c = core ?? await loading;
    if (!c || disposed) return 'unavailable';
    try { return await c[name](...args); } catch (e) { fail(name, e); return 'error'; }
  };

  return {
    ready: loading.then(() => undefined),
    show: call('show'),
    setMode: call('setMode'),
    replay: call('replay'),
    highlight: call('highlight'),
    setExploded: call('setExploded'),
    setInsets: call('setInsets'),
    resetView: call('resetView'),
    setLean: call('setLean'),
    compose: call('compose'),
    photo: call('photo'),
    prefetch: call('prefetch'),
    prepare: call('prepare'),
    clear: call('clear'),
    setZoomLimit: call('setZoomLimit'),
    pause: call('pause'),
    resume: call('resume'),
    dispose() {
      if (disposed) return;
      disposed = true;
      core?.dispose();
      core = null;
      listeners.forEach((s) => s.clear());
    },
    on(event, cb) {
      const set = listeners.get(event);
      if (!set) return () => {};
      set.add(cb);
      if (event === 'error' && lastError) queueMicrotask(() => set.has(cb) && cb(lastError));
      return () => set.delete(cb);
    },
    /** Dev only: the live core (null until ready). */
    get debug() { return core; },
  };
}
