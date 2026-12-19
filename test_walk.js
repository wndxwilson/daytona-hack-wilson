// Run with node test_walk.js. Drive the projector clock with public café state.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('web/scene.js', 'utf8');
const nodes = new Set();
const activity = {};
const occupancy = {};
const motion = { matches: false };
let now = 0;
const document = {
  querySelector(selector) {
    return {
      '#guests': { append: node => nodes.add(node) },
      '#names': { append() {} },
      '#guest': { content: { firstElementChild: { cloneNode() {
        const label = { style: {}, classList: { toggle() {} }, remove() {} };
        const flags = new Set();
        return {
          label, flags, style: {},
          classList: { toggle(name, enabled) { enabled ? flags.add(name) : flags.delete(name); } },
          querySelector: selector => selector === '.guest-name' ? label : {},
          remove() { nodes.delete(this); },
        };
      } } } },
      '#activity': activity,
      '#occupancy': occupancy,
    }[selector];
  },
};
const context = {
  document, matchMedia: () => motion, performance: { now: () => now },
  requestAnimationFrame() {}, drawAvatar() {},
};
vm.runInNewContext(
  source.slice(source.indexOf('const tables'), source.indexOf('function seating')) +
  source.slice(source.indexOf('const stage'), source.indexOf('async function poll')),
  context,
);

const people = Array.from({ length: 5 }, (_, i) => ({
  id: String(i), name: 'Guest ' + i, avatar: i % 4, table: null, side: null, speaking: false,
}));
const show = guests => context.updateScene({ guests, capacity: 5 });
const position = node => [
  Math.round(parseFloat(node.style.left) * 4.8),
  Math.round(parseFloat(node.style.top) * 2.7),
];
const tick = duration => {
  for (let end = now + duration; now < end;) {
    now += 20;
    context.walk(now);
    const visible = [...nodes];
    for (const [i, a] of visible.entries()) {
      const [ax, ay] = position(a);
      const top = node => Math.round(parseFloat(node.label.style.top) * 2.7);
      for (const b of visible.slice(i + 1)) {
        const [bx, by] = position(b);
        assert.ok(Math.abs(ax - bx) >= 30 || Math.abs(ay - by) >= 14,
          'avatars stay apart: ' + [ax, ay, bx, by]);
        assert.ok(Math.abs(ax - bx) >= 65 || Math.abs(top(a) - top(b)) >= 11.99,
          'name tags stay apart');
      }
    }
  }
};

show(people);
tick(20);
const guests = [...nodes];
const starts = guests.map(position);
tick(800);
assert.ok(guests.every((guest, i) => position(guest)[0] !== starts[i][0]));
assert.equal(occupancy.textContent, '5 / 5 guests');

const paired = people.map((person, i) => i === 4 ? person : {
  ...person, table: Math.floor(i / 2), side: i % 2, speaking: i % 2 === 1,
});
show(paired);
tick(6500);
assert.deepEqual(guests.slice(0, 4).map(position), [[100, 189], [180, 189], [299, 189], [379, 189]]);
assert.equal(activity.textContent, 'Two conversations underway');
assert.deepEqual(guests.map(guest => guest.flags.has('speaking')), [false, true, false, true, false]);
assert.ok(guests[4].flags.has('roaming'));

show([
  { ...paired[0], side: 1 },
  { ...paired[1], side: 0 },
  paired[2],
  people[3],
  { ...people[4], table: 1, side: 1 },
]);
tick(8500);
assert.deepEqual([guests[0], guests[1], guests[4]].map(position), [[180, 189], [100, 189], [379, 189]]);

show(people.slice(1).reverse());
assert.deepEqual([...nodes], guests.slice(1), 'kick and input reordering preserve the remaining guest nodes');
tick(6500);
assert.ok([...nodes].every(guest => guest.flags.has('roaming') && position(guest)[1] >= 237));

motion.matches = true;
show(paired);
tick(20);
assert.equal([...nodes].find(guest => guest.label.textContent === 'Guest 0').style.top, 189 / 2.7 + '%');
show([]);
assert.equal(nodes.size, 0);

motion.matches = false;
const companies = ['Daytona', 'Alook', 'Nosana', 'Qwen Cloud'].map((name, i) => ({
  ...people[i], name, id: name, role: 'Example role',
}));
context.updateScene({ guests: people, companies, capacity: 5 });
tick(2000);
assert.equal(nodes.size, 9);
assert.equal(occupancy.textContent, '5 / 5 guests');
context.updateScene({ guests: [paired[0], ...people.slice(1)],
  companies: [{ ...companies[0], table: 0, side: 1 }, ...companies.slice(1)], capacity: 5 });
tick(6500);
assert.deepEqual(position([...nodes][5]), [180, 189]);

show([]);
show([{ ...people[0], x: 40 }, { ...people[1], x: 440 }]);
tick(100);
const walkers = [...nodes];
show([{ ...people[0], x: 64 }, { ...people[1], x: 416 }]);
tick(1000);
assert.deepEqual(walkers.map(position), [[64, 216], [416, 216]]);
