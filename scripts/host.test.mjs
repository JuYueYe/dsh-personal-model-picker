import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const states = [];
let now = 0;
const timers = new Map();
const clock = {
  setTimeout(fn, delay) { timers.set(fn, now + delay); return fn; },
  clearTimeout(fn) { timers.delete(fn); }
};
function advance(ms) {
  now += ms;
  for (const [fn, due] of timers) {
    if (due <= now) { timers.delete(fn); fn(); }
  }
}
let cursor, slot, component, address, request, factory;
const jsx = (type, props) => ({ type, ...props });
const react = {
  useRef: current => ({ current }), useId: () => 'picker',
  useEffect() {}, useLayoutEffect() {}, useMemo: fn => fn(),
  useSyncExternalStore: (_, read) => read(),
  useState(initial) {
    const i = cursor++;
    if (!(i in states)) states[i] = initial;
    return [states[i], value => { states[i] = value }];
  }
};
function createSnapshotStore(value) {
  const watchers = new Set();
  return {
    getSnapshot: () => value,
    subscribe(fn) { watchers.add(fn); return () => watchers.delete(fn); },
    set(next) { value = next; watchers.forEach(fn => fn()); },
    update(fn) { fn(value); this.set(value); }
  };
}
vm.runInNewContext(readFileSync(new URL('../dist/client.cjs', import.meta.url), 'utf8'), {
  window: { ...clock, __ModuleLoader__: { load(bundle) { factory = bundle.factory; } } }
});
const modules = {
  react, 'react/jsx-runtime': { jsx, jsxs: jsx },
  '@deepseek-ai/dsh-client-ui-primitives/client': {},
  '@deepseek-ai/dsh-client-store': { createSnapshotStore },
  '@deepseek-ai/cordis': { Service: class { constructor(ctx) { this.ctx = ctx; } } }
};
const plugin = factory(id => { assert.ok(modules[id], id); return modules[id]; });
const binding = { session: { projections: { faceOf: () => createSnapshotStore({}) } } };
const capture = async payload => { request = payload; return { ok: true }; };
const selection = { provider: 'a', model: 'one' };
const ctx = {
  effect: fn => fn(), on() {}, get: () => ({ register() {} }),
  inject: (_, fn) => fn(ctx), plugin(C) { this.modelDirectories = new C(this); },
  locale: { register() {}, bind: () => key => key },
  sessions: { scope: () => ctx, binding: () => binding, subagentAddress: () => address },
  remote: {
    $on() {}, session: { selectModel: capture }, subagents: { selectModelByUser: capture },
    models: { catalog: async () => ({ ok: true, value: {
      default: selection, failures: [],
      groups: [{ id: 'a', name: 'Alpha', models: [{ id: 'one', name: 'One' }] },
        { id: 'b', name: 'Beta', models: [{ id: 'two', name: 'Two' }] }]
    } }) }
  },
  slots: { inject: (_, fn) => fn(), register(s, c) { slot = s; component = c; } }
};
plugin.apply(ctx);
const directory = ctx.modelDirectories.directoryFor('s');
assert.equal((await directory.load()).routable, true);
const slots = {};
function render() {
  cursor = 0;
  return component({ ...slot.inject('s'), t: key => key, useDocumentPortal: () => 'portal',
    renderSlot(name, props, args) {
      assert.ok(slot.children[name]);
      slots[name.split('.').pop()] = { props, args };
      return args?.fallback;
    }
  });
}
render().children[0].onClick();
const menu = () => render().children[2].children.children;
menu();
slots.options.props.openPane({ key: 'team', title: 'Team' });
menu();
assert.equal(slots.pane.args.entryKey, 'team');
render().children[0].onClick();
render().children[0].onClick();
menu()[0].children[0].onClick();
assert.ok(menu().some(node => node?.className === 'personal-model-columns'));
const columns = () => menu().find(node => node?.className === 'personal-model-columns').children;
const [, providers, models] = columns();
const [alpha, beta] = providers.children[0];
const active = () => columns()[2].key;
beta.onClick();
assert.equal(active(), 'b');
alpha.onMouseEnter({ clientX: 20, clientY: 65 });
advance(170);
alpha.onMouseMove({ clientX: 20, clientY: 53 });
advance(180);
alpha.onMouseMove({ clientX: 55, clientY: 52 });
advance(200);
assert.equal(active(), 'b');
models.onMouseEnter();
advance(500);
assert.equal(active(), 'b');
alpha.onMouseEnter({ clientX: 22, clientY: 53 });
advance(299);
assert.equal(active(), 'b');
advance(1);
assert.equal(active(), 'a');
beta.onMouseEnter({ clientX: 32, clientY: 95 });
beta.onMouseLeave();
advance(400);
assert.equal(active(), 'a');
beta.onFocus();
assert.equal(active(), 'b');
await directory.select(selection);
assert.equal(request.sessionId, 's');
address = { mode: 'continuable' };
await directory.select(selection);
assert.equal(request.childSessionId, 's');
address = { mode: 'readonly' };
assert.equal(render(), null);
await assert.rejects(directory.select(selection));
console.log('DSH 0.3 simulated host checks passed');
