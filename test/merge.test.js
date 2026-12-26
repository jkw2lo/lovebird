import test from 'node:test';
import assert from 'node:assert/strict';
import { merge3 } from '../src/lib/merge.js';

const base = { city: 'Toronto', budget: 100, guests: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Ben' }] };

test('edits to different fields are both kept', () => {
  assert.deepEqual(merge3(base, { ...base, city: 'NYC' }, { ...base, budget: 200 }), { ...base, city: 'NYC', budget: 200 });
});

test('both adding a guest keeps both', () => {
  const mine = [...base.guests, { id: 'c', name: 'Cy' }];
  const theirs = [...base.guests, { id: 'd', name: 'Di' }];
  assert.deepEqual(merge3(base.guests, mine, theirs).map((g) => g.id).sort(), ['a', 'b', 'c', 'd']);
});

test('different fields of the same guest are both kept', () => {
  const b = [{ id: 'a', name: 'Ana', meal: '', rsvp: 'no' }];
  assert.deepEqual(merge3(b, [{ ...b[0], meal: 'Fish' }], [{ ...b[0], rsvp: 'yes' }]), [{ id: 'a', name: 'Ana', meal: 'Fish', rsvp: 'yes' }]);
});

test('a deletion sticks if the other side left the item alone', () => {
  assert.deepEqual(merge3(base.guests, [base.guests[0]], [...base.guests, { id: 'c' }]).map((g) => g.id), ['a', 'c']);
  assert.deepEqual(merge3(base.guests, [...base.guests, { id: 'c' }], [base.guests[1]]).map((g) => g.id), ['b', 'c']);
});

test('deleting something the other side edited keeps the edit', () => {
  assert.deepEqual(merge3(base.guests, [base.guests[0]], [base.guests[0], { id: 'b', name: 'Benny' }])[1], { id: 'b', name: 'Benny' });
});

test('my version wins a true conflict, theirs when there is no base', () => {
  assert.equal(merge3('x', 'mine', 'theirs'), 'mine');
  assert.equal(merge3(undefined, 'mine', 'theirs'), 'theirs');
});

test('without a base, lists are combined and nothing is dropped', () => {
  assert.deepEqual(merge3(undefined, [{ id: 'a' }], [{ id: 'b' }]).map((g) => g.id).sort(), ['a', 'b']);
});

test('my reordering is kept', () => {
  const [a, b] = base.guests;
  assert.deepEqual(merge3([a, b], [b, a], [a, { ...b, name: 'Benny' }]).map((g) => g.id), ['b', 'a']);
});

test('lists of words', () => {
  assert.deepEqual(merge3(['x', 'y'], ['x', 'z'], ['x', 'y', 'w']).sort(), ['w', 'x', 'z']);
});
