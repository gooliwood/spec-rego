// L059-search: contains, indexof, indexof_n, strings.count (code point indices). Its row is in
// DESIGN.md "Leaves".
//
// All four search a string for a substring, as Go's strings package does, and every index they give
// counts code points, not UTF-16 units or bytes: indexof("🍧🍨🧁🍰🍮", "🍮") is 4. Matching itself is
// on the text as written, so a substring is found wherever its code points occur in order.
// - contains(haystack, needle): whether needle occurs in haystack; the empty needle occurs everywhere,
//   the empty haystack included.
// - indexof(haystack, needle): the code point index of the first occurrence, or -1. The empty needle is
//   the eval_builtin_error `indexof: empty search character`, in the empty haystack too.
// - indexof_n(haystack, needle): the code point indices of every occurrence, left to right, overlapping
//   ones included -- after a match the search resumes one code point past its start, so
//   indexof_n("aaa", "aa") is [0, 1] -- or the empty array. The empty needle is
//   `indexof_n: empty search character`.
// - strings.count(haystack, needle): how many non-overlapping occurrences, Go's strings.Count: the
//   empty needle counts one more than the haystack's code points (strings.count("dummy", "") is 6,
//   strings.count("", "") is 1), and "11" occurs twice in "11111".
// Both operands of each must be strings, as the catalogue declares (string, string): anything else is
// the eval_type_error `<name>: operand <pos> must be string but got <type>`, the first operand checked
// first.

import { num } from '../core/number.js';
import { builtinError, operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf } from '../core/value.js';

// The two string operands of `name`, checked in order.
function strings(name, [haystack, needle]) {
  operandOf(name, 1, haystack, 'string');
  operandOf(name, 2, needle, 'string');
  return [haystack, needle];
}

// The code points before the UTF-16 offset `at` in `text`.
function codePointsBefore(text, at) {
  return [...text.slice(0, at)].length;
}

// The UTF-16 offsets of needle's occurrences in haystack, needle not empty: every occurrence when
// `overlapping`, else the non-overlapping ones strings.count counts.
function occurrences(haystack, needle, overlapping) {
  const found = [];
  const step = overlapping ? (needle.codePointAt(0) > 0xffff ? 2 : 1) : needle.length;
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at === -1) return found;
    found.push(at);
    from = at + step;
  }
}

function contains(args) {
  const [haystack, needle] = strings('contains', args);
  return haystack.includes(needle);
}

function indexOf(args) {
  const [haystack, needle] = strings('indexof', args);
  if (needle === '') throw builtinError('indexof', 'empty search character');
  const at = haystack.indexOf(needle);
  return num(at === -1 ? -1 : codePointsBefore(haystack, at));
}

function indexOfN(args) {
  const [haystack, needle] = strings('indexof_n', args);
  if (needle === '') throw builtinError('indexof_n', 'empty search character');
  return arrayOf(occurrences(haystack, needle, true).map((at) => num(codePointsBefore(haystack, at))));
}

function count(args) {
  const [haystack, needle] = strings('strings.count', args);
  if (needle === '') return num([...haystack].length + 1);
  return num(occurrences(haystack, needle, false).length);
}

defineBuiltin('contains', { fn: contains });
defineBuiltin('indexof', { fn: indexOf });
defineBuiltin('indexof_n', { fn: indexOfN });
defineBuiltin('strings.count', { fn: count });
