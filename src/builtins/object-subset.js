// L053-object-subset: object.subset. Its row is in DESIGN.md "Leaves".
//
// object.subset(super, sub) is true when sub is a subset of super, by the pair of their types:
// - two objects: every key of sub is in super, and the values under a shared key are equal, or are
//   themselves a subset pair of two objects, two sets or two arrays, checked the same way, recursively
//   for objects. A nested array against a nested set (or any other unlike pair) under a key is not a
//   subset, however the elements line up: the array/set pairing is only for the two operands themselves.
// - two sets: every element of sub is an element of super, exactly; nested values are not matched up
//   against one another, so {{"a", "b"}} is not a subset of {{"a", "b", "c"}}.
// - two arrays: sub appears in super contiguously and in order, element for element exactly; the empty
//   array is a subset of every array. No recursion into the elements.
// - an array super and a set sub: super contains every element of sub, in any order, exactly. The count
//   is of super's elements that are in sub, repeats included, as OPA counts them: [1, 1] against {1, 2}
//   is true, and [] against the empty set is false while [1] against it is true.
// Any other pairing -- a scalar on either side, an object against an array or a set, a set super against
// an array sub -- is the eval_type_error `both arguments object.subset must be of the same type or array
// and set`, OPA's words for it, with no operand named.

import { CODES, regoError } from '../core/errors.js';
import { defineBuiltin } from '../core/registry.js';
import { equal, isArray, isObject, isSet } from '../core/value.js';

// Two sets: every element of sub is in super, exactly.
function setSubset(superSet, subSet) {
  return subSet.values().every((element) => superSet.has(element));
}

// Two arrays: sub contiguously in super, element for element exactly.
function arraySubset(superArray, subArray) {
  if (subArray.length > superArray.length) return false;
  for (let start = 0; start + subArray.length <= superArray.length; start += 1) {
    let matched = true;
    for (let i = 0; i < subArray.length; i += 1) {
      if (!equal(superArray[start + i], subArray[i])) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return subArray.length === 0;
}

// An array super and a set sub: super's elements that are in sub, repeats counted, reach sub's size;
// the empty sub is met by the first element of a non-empty super and by nothing in an empty one.
function arraySetSubset(superArray, subSet) {
  let unmatched = subSet.size;
  for (const element of superArray) {
    if (subSet.has(element)) unmatched -= 1;
    if (unmatched === 0) return true;
  }
  return false;
}

// The values under one shared key of two objects: equal, or a subset pair of a like type.
function valueSubset(superValue, subValue) {
  if (equal(superValue, subValue)) return true;
  if (isObject(superValue) && isObject(subValue)) return objectSubset(superValue, subValue);
  if (isSet(superValue) && isSet(subValue)) return setSubset(superValue, subValue);
  if (isArray(superValue) && isArray(subValue)) return arraySubset(superValue, subValue);
  return false;
}

// Two objects: every key of sub is in super with a subset value under it.
function objectSubset(superObject, subObject) {
  return subObject.entries().every(([key, subValue]) => {
    const superValue = superObject.get(key);
    return superValue !== undefined && valueSubset(superValue, subValue);
  });
}

function subset([superValue, subValue]) {
  if (isObject(superValue) && isObject(subValue)) return objectSubset(superValue, subValue);
  if (isSet(superValue) && isSet(subValue)) return setSubset(superValue, subValue);
  if (isArray(superValue) && isArray(subValue)) return arraySubset(superValue, subValue);
  if (isArray(superValue) && isSet(subValue)) return arraySetSubset(superValue, subValue);
  throw regoError(
    CODES.evalType,
    'both arguments object.subset must be of the same type or array and set',
  );
}

defineBuiltin('object.subset', { fn: subset });
