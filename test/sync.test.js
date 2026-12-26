import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { closeAll, openDevice, startOnline, until, wait } from './helpers/device.js';

const ANA = 'ana@example.com';
const BEN = 'ben@example.com';

afterEach(closeAll);

const plan = (d) => d.update((s) => { s.onboarded = true; s.wedding.partner1 = 'Ana'; s.wedding.partner2 = 'Ben'; });
const saved = (d, id) => until('the event to be saved online', () => d.status(id) === 'saved');
const online = (server, id, part) => JSON.parse(server.docs.get(`events/${id}/parts/${part}`).json);

// Ana has a plan online with two guests, and Ben has opened it.
async function together() {
  const server = startOnline({ mayCreate: [ANA] });
  const ana = await openDevice(ANA);
  plan(ana);
  ana.update((s) => { s.guests = [{ id: 'g1', first: 'Cy', meal: '', rsvp: 'pending' }, { id: 'g2', first: 'Di', meal: '', rsvp: 'pending' }]; });
  await ana.signIn();
  const { id } = ana.getState();
  await saved(ana, id);
  await ana.cloud.invite(id, ' Ben@Example.com ');
  const ben = await openDevice(BEN);
  await ben.signIn();
  await until('the event to open for Ben', () => ben.getState().id === id);
  await saved(ben, id);
  return { server, ana, ben, id };
}

test('signing in saves the event online once, without keys', async () => {
  const server = startOnline({ mayCreate: [ANA] });
  const ana = await openDevice(ANA);
  plan(ana);
  ana.update((s) => { s.settings.apiKey = 'sk-secret'; s.settings.shareKey = 'share-secret'; });
  await ana.signIn();
  await saved(ana);
  const { id } = ana.getState();
  assert.equal(online(server, id, 'wedding').partner1, 'Ana');
  assert.doesNotMatch(JSON.stringify([...server.docs]), /secret/);
  const before = server.attempts.length;
  await wait(300);
  assert.equal(server.attempts.length, before, 'nothing more is sent while nothing changes');
});

test('a refused event stops, says why, and saves on Try again', async () => {
  const server = startOnline({ mayCreate: [] });
  const ana = await openDevice(ANA);
  plan(ana);
  await ana.signIn();
  await until('an explanation', () => /isn't allowed to save new events/.test(ana.status()));
  await wait(500);
  assert.ok(server.attempts.length <= 2, `tried ${server.attempts.length} times`);
  assert.match(ana.status(), /isn't allowed to save new events/);
  server.mayCreate.push(ANA);
  ana.cloud.retry(ana.getState().id);
  await saved(ana);
  assert.equal(online(server, ana.getState().id, 'wedding').partner1, 'Ana');
});

test('edits go both ways', async () => {
  const { ana, ben } = await together();
  ana.update((s) => { s.wedding.city = 'Toronto'; });
  await until("Ana's edit to reach Ben", () => ben.getState().wedding.city === 'Toronto');
  ben.update((s) => { s.wedding.budget = 1234; });
  await until("Ben's edit to reach Ana", () => ana.getState().wedding.budget === 1234);
});

test('editing the same guest at the same time keeps both edits', async () => {
  const { server, ana, ben, id } = await together();
  ana.update((s) => { s.guests[0].meal = 'Fish'; });
  ben.update((s) => { s.guests[0].rsvp = 'yes'; s.guests.push({ id: 'g3', first: 'Ed', meal: '', rsvp: 'pending' }); });
  const done = (d) => { const [g] = d.getState().guests; return g.meal === 'Fish' && g.rsvp === 'yes' && d.getState().guests.length === 3; };
  await until('both devices to have both edits', () => done(ana) && done(ben));
  assert.deepEqual(online(server, id, 'guests'), ana.getState().guests);
  const before = server.attempts.length;
  await wait(300);
  assert.equal(server.attempts.length, before, 'the two devices settle');
});

test('photos reach the other device', async () => {
  const { ana, ben } = await together();
  const photo = await ana.photos.storePhoto(new Blob(['a photo'], { type: 'image/webp' }));
  ana.update((s) => { s.saves.push({ id: 's1', imageId: photo, boardId: 'b_inspo' }); });
  await until('the save to reach Ben', () => ben.getState().saves.length === 1);
  const { blob } = await ben.photos.getPhoto(photo);
  assert.equal(await blob.text(), 'a photo');
});

test('someone removed keeps their copy but it stops syncing', async () => {
  const { server, ana, ben, id } = await together();
  await ana.cloud.removeMember(id, BEN);
  await until('Ben to be told', () => ben.status(id) === 'gone');
  const before = server.attempts.length;
  ben.update((s) => { s.wedding.city = 'Paris'; });
  await wait(300);
  assert.equal(server.attempts.length, before);
  assert.equal(ben.getState().wedding.city, 'Paris');
  assert.notEqual(ana.getState().wedding.city, 'Paris');
});

test('deleting an event removes all of it online, and other devices keep their copy', async () => {
  const { server, ana, ben, id } = await together();
  await ana.cloud.deleteEvent(id);
  assert.deepEqual([...server.docs.keys()], []);
  assert.equal(ana.getPlan(id), null);
  await until('Ben to be told', () => ben.status(id) === 'gone');
  await wait(300);
  assert.equal(ben.getPlan(id).wedding.partner1, 'Ana');
  assert.deepEqual([...server.docs.keys()], [], 'it is not put back');
});

test('reopening the browser sends nothing, and picks up what it missed', async () => {
  const { server, ana, ben, id } = await together();
  await ben.close();
  ana.update((s) => { s.wedding.city = 'Oslo'; });
  await until("Ana's edit to be online", () => online(server, id, 'wedding').city === 'Oslo');
  const before = server.attempts.length;
  const again = await openDevice(BEN, ben.storage);
  assert.equal(again.getState().id, id);
  await again.signIn();
  await until('Ben to catch up', () => again.getState().wedding.city === 'Oslo');
  await wait(300);
  assert.equal(server.attempts.length, before);
});

test("an event from a newer Lovebird isn't overwritten", async () => {
  const { server, ana, id } = await together();
  const event = server.docs.get(`events/${id}`);
  const meta = { json: JSON.stringify({ ...online(server, id, 'meta'), version: 999 }), rev: event.rev + 1 };
  server.docs.set(`events/${id}/parts/meta`, meta);
  server.docs.set(`events/${id}`, { ...event, rev: event.rev + 1 });
  const before = server.writes.length;
  ana.update((s) => { s.wedding.city = 'Rome'; });
  server.clients.forEach((tell) => tell());
  await until('Ana to be told to reload', () => /newer Lovebird/.test(ana.status(id)));
  await wait(200);
  assert.equal(server.writes.length, before);
  assert.equal(ana.getState().wedding.city, 'Rome');
});
