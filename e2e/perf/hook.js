// Perf harness only (LYR-515): React's profiling build reports each commit here, and what took long goes to logcat.
/* eslint-disable */
const now = () => performance.now();
const nameOf = (f) => {
  const t = f.type;
  if (typeof t === 'string') return t;
  if (t && typeof t === 'object') { const i = t.render || t.type || t; return t.displayName || i.displayName || i.name || 'obj'; }
  if (typeof t === 'function') return t.displayName || t.name || 'fn';
  return `#${f.tag}`;
};
let hosts = 0;
const count = (f) => { for (let c = f; c; c = c.sibling) { if (c.tag === 5) hosts++; if (c.child) count(c.child); } };
globalThis.__perfHosts = null;
let lastRoot = null;
const log = (o) => console.log('PERF ' + JSON.stringify(o));
const add = (map, name, ms, mounted) => { const e = map.get(name) || [0, 0, 0]; e[0]++; e[1] += ms; if (mounted) e[2]++; map.set(name, e); };
function self(f) { let s = f.actualDuration || 0; for (let c = f.child; c; c = c.sibling) s -= c.actualDuration || 0; return Math.max(0, s); }
function walk(f, prev, map, screen) {
  const bailed = prev && f.child === prev.child;
  const did = !prev || (f.flags & 1);
  if (did || (f.actualDuration || 0) > 0) add(map, nameOf(f), self2(f, prev), !prev);
  if (bailed) return;
  for (let c = f.child; c; c = c.sibling) walk(c, c.alternate && prev ? c.alternate : null, map, screen);
}
function self2(f, prev) {
  if (prev && f.child === prev.child) return f.actualDuration || 0;
  return self(f);
}
const hook = {
  renderers: new Map(), supportsFiber: true, isDisabled: false, checkDCE() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onScheduleFiberRoot() {}, setStrictMode() {},
  inject(internals) { this.renderers.set(1, internals); return 1; },
  onCommitFiberRoot(id, root) {
    const t = now();
    const f = root.current;
    lastRoot = root;
    const total = f.actualDuration || 0;
    if (total < 4) return;
    const map = new Map();
    walk(f, f.alternate, map);
    let n = 0, m = 0;
    map.forEach((v) => { n += v[0]; m += v[2]; });
    const top = [...map].sort((a, b) => b[1][1] - a[1][1]).slice(0, 22).map(([k, v]) => [k, v[0], Math.round(v[1]), v[2]]);
    log({ k: 'commit', at: Math.round(t), ms: Math.round(total), n, m, top, walk: Math.round(now() - t) });
  },
};
globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
// Long stretches of the JS thread, and the native views React keeps
let last = now();
setInterval(() => { const t = now(); if (t - last > 90) log({ k: 'busy', at: Math.round(last), ms: Math.round(t - last - 25) }); last = t; }, 25);
let kept = 0;
setInterval(() => { if (!lastRoot) return; hosts = 0; count(lastRoot.current.child); if (hosts !== kept) { kept = hosts; log({ k: 'hosts', at: Math.round(now()), n: hosts }); } }, 4000);
globalThis.__perfPush = (e) => { if (e.kind === 'time' && e.ms > 4) log({ k: 'time', at: Math.round(now()), ms: e.ms, label: e.label }); else if (e.kind === 'mark') log({ k: 'mark', at: Math.round(now()), label: e.label }); };
globalThis.__perfT = (label, fn) => () => {
  const t = now();
  try { return fn(); } finally { const ms = now() - t; if (ms > 8) log({ k: 'hook', at: Math.round(t), ms: Math.round(ms), label }); }
};
// What changed a memo: its place and the dependencies that aren't the ones of the last time, one line a frame
const depsWas = new Map();
let depsNow = [];
globalThis.__perfD = (label, names, deps) => {
  const was = depsWas.get(label);
  depsWas.set(label, deps);
  if (was && was.length === deps.length && deps.some((d, i) => !Object.is(d, was[i]))) {
    const all = names.split('|');
    if (!depsNow.length) setTimeout(() => { console.log('PERF ' + JSON.stringify({ k: 'mark', at: Math.round(now()), label: 'deps ' + depsNow.join(' ; ') })); depsNow = []; }, 0);
    depsNow.push(label.replace('Screen', '') + ' ' + deps.map((d, i) => (Object.is(d, was[i]) ? '' : all[i])).filter(Boolean).join(','));
  }
  return deps;
};
globalThis.__perfRoot = (real) => (...args) => {
  const t = now();
  try { return real(...args); } finally { const ms = now() - t; if (ms > 4) log({ k: 'layout', at: Math.round(t), ms: Math.round(ms) }); }
};
