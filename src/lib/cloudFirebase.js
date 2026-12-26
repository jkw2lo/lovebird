// The online copy, in Firestore. Loaded only when Firebase is set up in config.js.
//
//   events/{id}                 who can open it, its title, and `rev`, which goes up with every save
//   events/{id}/parts/{name}    one part of the plan (guests, vendors…) as JSON, with the rev it changed in
//   events/{id}/photos/{id}     one photo each
//
// firestore.rules has the matching access rules. Change them together.

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { arrayRemove, arrayUnion, Bytes, collection, deleteDoc, doc, getDoc, getDocsFromServer, getFirestore, onSnapshot, query, runTransaction, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { FIREBASE } from '../config.js';

const app = initializeApp(FIREBASE);
const auth = getAuth(app);
const db = getFirestore(app);

const eventRef = (id) => doc(db, 'events', id);
const partsOf = (id) => collection(db, 'events', id, 'parts');
const photosOf = (id) => collection(db, 'events', id, 'photos');

// Firestore holds on to writes while you're offline and never says so. Say so.
function online(write) {
  let timer;
  const tooLong = new Promise((_, fail) => { timer = setTimeout(() => fail(Object.assign(new Error('No answer from Firestore.'), { code: 'unavailable' })), 20000); });
  return Promise.race([write, tooLong]).finally(() => clearTimeout(timer));
}

export function onUser(fn) {
  return onAuthStateChanged(auth, (u) => fn(u && u.email ? { uid: u.uid, email: u.email.toLowerCase(), name: u.displayName || u.email } : null));
}

export async function signIn() {
  const google = new GoogleAuthProvider();
  google.setCustomParameters({ prompt: 'select_account' });
  await signInWithPopup(auth, google);
}

export const signOutUser = () => signOut(auth);

/** Calls onList with every event this person can open, now and whenever one changes. */
export function watch(user, onList, onError) {
  return onSnapshot(query(collection(db, 'events'), where('members', 'array-contains', user.email)), { includeMetadataChanges: true }, (snap) => {
    // Only the server knows whether an event is really there or gone, so skip answers from
    // memory and our own writes it hasn't accepted yet. Another call follows once it has.
    if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) onList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  }, onError);
}

export async function create(id, user, title) {
  await online(setDoc(eventRef(id), { owner: user.uid, ownerEmail: user.email, members: [user.email], title, rev: 0, updatedAt: serverTimestamp() }));
}

/** The parts that changed after `rev`. */
export async function pull(id, rev) {
  const snap = await getDocsFromServer(query(partsOf(id), where('rev', '>', rev)));
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data().json]));
}

/**
 * Saves the parts in `changes`. If someone saved since `rev`, `combine(name, theirs)`
 * works out what to write instead. Returns what was written.
 */
export function push(id, rev, changes, combine, title) {
  return runTransaction(db, async (tx) => {
    const event = await tx.get(eventRef(id));
    const now = event.data().rev;
    const parts = { ...changes };
    if (now !== rev) {
      for (const name of Object.keys(changes)) {
        const theirs = await tx.get(doc(partsOf(id), name));
        if (theirs.exists() && theirs.data().rev > rev) parts[name] = combine(name, theirs.data().json);
      }
    }
    for (const [name, json] of Object.entries(parts)) tx.set(doc(partsOf(id), name), { json, rev: now + 1 });
    tx.update(eventRef(id), { rev: now + 1, title, updatedAt: serverTimestamp() });
    return { parts, before: now, rev: now + 1 };
  });
}

export async function savePhoto(eventId, photoId, blob) {
  const data = Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()));
  await online(setDoc(doc(photosOf(eventId), encodeURIComponent(photoId)), { type: blob.type, data }));
}

export async function loadPhoto(eventId, photoId) {
  const snap = await getDoc(doc(photosOf(eventId), encodeURIComponent(photoId)));
  return snap.exists() ? new Blob([snap.data().data.toUint8Array()], { type: snap.data().type }) : null;
}

export const invite = (id, email) => online(updateDoc(eventRef(id), { members: arrayUnion(email) }));
export const removeMember = (id, email) => online(updateDoc(eventRef(id), { members: arrayRemove(email) }));

export async function removeEvent(id) {
  // The event itself goes last: the rules look at it to decide whether you may delete the rest.
  for (const from of [partsOf(id), photosOf(id)]) {
    const snap = await getDocsFromServer(from);
    await online(Promise.all(snap.docs.map((d) => deleteDoc(d.ref))));
  }
  await online(deleteDoc(eventRef(id)));
}
