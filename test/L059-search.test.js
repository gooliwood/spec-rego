// L059-search: contains, indexof, indexof_n, strings.count (code point indices) (DESIGN.md "Leaves").

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const run = (modules, query, extra = {}) => rego({ modules, query, ...extra });
const bound = (value) =>
  `[{"bindings":{"x":${value}},"expressions":[{"text":"x := data.test.p","value":true}]}]`;
const valueOf = (expr, extra = {}) => run([`package test\np := ${expr}`], 'x := data.test.p', extra);

test('contains, the empty needle included', () => {
  assert.equal(valueOf('contains("fireplace", "repl")'), bound('true'));
  assert.equal(valueOf('contains("abcdefgh", "defg")'), bound('true'));
  assert.equal(valueOf('contains("abcdefgh", "ac")'), bound('false'));
  assert.equal(valueOf('contains("abc", "")'), bound('true'));
  assert.equal(valueOf('contains("", "")'), bound('true'));
  assert.equal(valueOf('contains("", "x")'), bound('false'));
});

test('indexof gives a code point index, or -1', () => {
  assert.equal(valueOf('indexof("abcdefgh", "cde")'), bound('2'));
  assert.equal(valueOf('indexof("abcabcabcdefgh", "cde")'), bound('8'));
  assert.equal(valueOf('indexof("abcdefgh", "xyz")'), bound('-1'));
  assert.equal(valueOf('indexof("μx", "x")'), bound('1'));
  assert.equal(valueOf('indexof("μ", "μμ")'), bound('-1'));
  assert.equal(valueOf('indexof("skön var våren", "vår")'), bound('9'));
  assert.equal(valueOf('indexof("🍧🍨🧁🍰🍮", "🍮")'), bound('4'));
  assert.equal(valueOf('indexof("🍧🍨🧁🍰🍮", "🍧🍨🧁🍰🍮")'), bound('0'));
});

test('indexof_n gives every occurrence, code point indices, overlapping included', () => {
  assert.equal(valueOf('indexof_n("dogcat", "cat")'), bound('[3]'));
  assert.equal(valueOf('indexof_n("dogcatdogcat", "cat")'), bound('[3,9]'));
  assert.equal(valueOf('indexof_n("dogcat", "rabbit")'), bound('[]'));
  assert.equal(valueOf('indexof_n("😇😀😇😀😇😀", "😀")'), bound('[1,3,5]'));
  assert.equal(valueOf('indexof_n("😇😀😇😀😇😀", "😂")'), bound('[]'));
  assert.equal(valueOf('indexof_n("aaa", "aa")'), bound('[0,1]'));
});

test('strings.count counts non-overlapping occurrences, the empty needle by code points', () => {
  assert.equal(valueOf('strings.count("cheese", "e")'), bound('3'));
  assert.equal(valueOf('strings.count("hello hello hello world", "hello")'), bound('3'));
  assert.equal(valueOf('strings.count("dummy", "x")'), bound('0'));
  assert.equal(valueOf('strings.count("dummy", "")'), bound('6'));
  assert.equal(valueOf('strings.count("", "")'), bound('1'));
  assert.equal(valueOf('strings.count("", "x")'), bound('0'));
  assert.equal(valueOf('strings.count("11111", "11")'), bound('2'));
  assert.equal(valueOf('strings.count("11111", "11111")'), bound('1'));
  assert.equal(valueOf('strings.count("🍧🍨", "")'), bound('3'));
});

test('the empty needle is an error for indexof and indexof_n, strict', () => {
  for (const [expr, message] of [
    ['indexof("abc", "")', 'indexof: empty search character'],
    ['indexof("", "")', 'indexof: empty search character'],
    ['indexof_n("abc", "")', 'indexof_n: empty search character'],
    ['indexof_n("", "")', 'indexof_n: empty search character'],
  ]) {
    assert.throws(
      () => valueOf(expr, { strict: true }),
      (err) => err.code === 'eval_builtin_error' && err.message === message,
    );
  }
});

test('a non-string operand is the eval_type_error, strict, first operand first', () => {
  const extra = { strict: true, input: '{"s":1}' };
  assert.throws(
    () => valueOf('contains(input.s, "x")', extra),
    (err) => err.code === 'eval_type_error'
      && err.message === 'contains: operand 1 must be string but got number',
  );
  assert.throws(
    () => valueOf('strings.count("x", input.s)', extra),
    (err) => err.code === 'eval_type_error'
      && err.message === 'strings.count: operand 2 must be string but got number',
  );
});
