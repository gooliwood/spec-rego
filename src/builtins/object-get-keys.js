// L050-object-get-keys: object.get (a key or a path), object.keys. Its row is in DESIGN.md "Leaves".
//
// object.get(object, key, default): a non-array key is looked up in the object as it stands, any value
// serving as a key; a missing key gives the default. An array key is a path: each element steps into the
// value so far as a ref does (OPA's Term.Get) -- an object by that element as a key, an array by that
// element as an index, a set by membership, giving the element itself when the set holds it. An array
// index is read from the number's text as OPA's Atoi64 reads it: digits with only zeros after a decimal
// point, so 1.0 is the index 1 and 1e1 is no index at all. A step that cannot be taken -- a missing key,
// an index out of range or not of that form, an element the set does not hold, a scalar with steps still
// to take -- gives the default, never an error. The empty path gives the object itself. An array key of
// the object itself is reached by wrapping it: object.get({[1, 2]: "x"}, [[1, 2]], null) is "x".
// object.keys(object) is the set of the object's keys, of whatever type they are.
//
// Only the first operand is checked: it must be an object, and anything else is the eval_type_error
// `object.get: operand 1 must be object but got <type>` (likewise object.keys), as the catalogue declares
// (object[any: any], any, any) and (object[any: any]).

import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { isArray, isNumber, isObject, isSet, setOf } from '../core/value.js';

// One path step: the value under `key` in `value`, or undefined when the step cannot be taken. A stored
// value is never undefined, so undefined says exactly that.
function step(value, key) {
  if (isObject(value)) return value.get(key);
  if (isSet(value)) return value.has(key) ? key : undefined;
  if (isArray(value) && isNumber(key)) {
    const m = /^(-?[0-9]+)(?:\.0+)?$/.exec(key.text);
    if (m !== null && key.text.replace('-', '').length <= 19) {
      const index = BigInt(m[1]);
      if (index >= 0n && index < BigInt(value.length)) return value[Number(index)];
    }
  }
  return undefined;
}

function objectGet([object, key, fallback]) {
  operandOf('object.get', 1, object, 'object');
  if (!isArray(key)) {
    const value = object.get(key);
    return value === undefined ? fallback : value;
  }
  let value = object;
  for (const element of key) {
    value = step(value, element);
    if (value === undefined) return fallback;
  }
  return value;
}

function objectKeys([object]) {
  operandOf('object.keys', 1, object, 'object');
  return setOf(object.keys());
}

defineBuiltin('object.get', { fn: objectGet });
defineBuiltin('object.keys', { fn: objectKeys });
