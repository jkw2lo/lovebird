// Combining two people's edits to the same event.
//
// `base` is the last version both sides had. Whatever only one side changed is kept.
// If both changed the same thing, `mine` wins, except when there's no base to compare
// with (a device that has never synced this event), where `theirs` wins.

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const hasIds = (list) => list.every((x) => isObject(x) && x.id);

export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  // A field that's undefined counts as missing, as it does in JSON.
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
}

export function merge3(base, mine, theirs) {
  if (same(mine, theirs)) return theirs;
  if (base !== undefined) {
    if (same(base, mine)) return theirs;
    if (same(base, theirs)) return mine;
  }
  if (isObject(mine) && isObject(theirs)) return mergeObjects(isObject(base) ? base : {}, mine, theirs);
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const from = Array.isArray(base) ? base : [];
    if (hasIds([...mine, ...theirs, ...from])) return mergeLists(from, mine, theirs);
    if ([...mine, ...theirs].every((x) => typeof x === 'string')) return mergeWords(from, mine, theirs);
  }
  return base === undefined ? theirs : mine;
}

// Undefined means "not there", so a deletion is a change like any other. Something one
// side deleted and the other edited is kept: losing an edit is worse than deleting twice.
function pick(base, mine, theirs) {
  if (mine === undefined) return base !== undefined && same(base, theirs) ? undefined : theirs;
  if (theirs === undefined) return base !== undefined && same(base, mine) ? undefined : mine;
  return merge3(base, mine, theirs);
}

function mergeObjects(base, mine, theirs) {
  const out = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const value = pick(base[k], mine[k], theirs[k]);
    if (value !== undefined) out[k] = value;
  }
  return out;
}

function mergeLists(base, mine, theirs) {
  const byId = (list) => new Map(list.map((x) => [x.id, x]));
  const [b, m, t] = [byId(base), byId(mine), byId(theirs)];
  const order = (list) => list.map((x) => x.id).filter((id) => b.has(id) && m.has(id) && t.has(id));
  const reordered = base.length && !same(order(mine), order(base));
  const [first, second] = reordered ? [mine, theirs] : [theirs, mine];
  const ids = [...new Set([...first, ...second].map((x) => x.id))];
  return ids.map((id) => pick(b.get(id), m.get(id), t.get(id))).filter((x) => x !== undefined);
}

function mergeWords(base, mine, theirs) {
  const removed = base.filter((x) => !mine.includes(x));
  return [...new Set([...theirs.filter((x) => !removed.includes(x)), ...mine.filter((x) => !base.includes(x))])];
}
