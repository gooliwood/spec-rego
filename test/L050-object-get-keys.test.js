// L050-object-get-keys: object.get (a key or a path), object.keys (DESIGN.md "Leaves").

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const run = (modules, query, extra = {}) => rego({ modules, query, ...extra });
const bound = (value) =>
  `[{"bindings":{"x":${value}},"expressions":[{"text":"x := data.test.p","value":true}]}]`;
const valueOf = (expr, extra = {}) => run([`package test\np := ${expr}`], 'x := data.test.p', extra);

test('object.get by a single key, found and missing, of any key type', () => {
  assert.equal(valueOf('object.get({"a": "b"}, "a", "c")'), bound('"b"'));
  assert.equal(valueOf('object.get({"a": "b"}, "c", "c")'), bound('"c"'));
  assert.equal(valueOf('object.get({1: 2}, 1, 3)'), bound('2'));
  assert.equal(valueOf('object.get({1: 2}, 2, 3)'), bound('3'));
  assert.equal(valueOf('object.get({"a": {"b": "c"}}, "a", true)'), bound('{"b":"c"}'));
  assert.equal(valueOf('object.get({[1, 2]: "x"}, [[1, 2]], null)'), bound('"x"'));
  assert.equal(valueOf('object.get({{"a"}: 1}, {"a"}, 2)'), bound('1'));
});

test('object.get by a path, through objects and arrays', () => {
  assert.equal(valueOf('object.get({"a": 1}, [], 2)'), bound('{"a":1}'));
  assert.equal(valueOf('object.get({"a": 1}, ["a"], 2)'), bound('1'));
  assert.equal(valueOf('object.get({"a": {"b": {"c": 1}}}, ["a", "b", "c"], 2)'), bound('1'));
  assert.equal(valueOf('object.get({1: {"b": {[1, 2, 3]: 1}}}, [1, "b", [1, 2, 3]], 2)'), bound('1'));
  assert.equal(valueOf('object.get({"a": {"b": [{"c": 1}]}}, ["a", "b", 0, "c"], 2)'), bound('1'));
  assert.equal(valueOf('object.get({"a": [10, 20]}, ["a", 1.0], 2)'), bound('20'));
  assert.equal(valueOf('object.get({"a": {"b"}}, ["a", "b"], 2)'), bound('"b"'));
});

test('a path step that cannot be taken gives the default, never an error', () => {
  assert.equal(valueOf('object.get({"a": 1}, ["b"], 2)'), bound('2'));
  assert.equal(valueOf('object.get({"a": {"b": 1}}, ["b", "a"], 2)'), bound('2'));
  assert.equal(valueOf('object.get({"a": {"b": [1, 2, 3]}}, ["a", "b", "a"], 2)'), bound('2'));
  assert.equal(valueOf('object.get({"a": [10]}, ["a", 1], 2)'), bound('2'));
  assert.equal(valueOf('object.get({"a": [10]}, ["a", -1], 2)'), bound('2'));
  assert.equal(valueOf('object.get({"a": [10]}, ["a", 0.5], 2)'), bound('2'));
  assert.equal(valueOf('object.get({"a": "s"}, ["a", "b"], 2)'), bound('2'));
  assert.equal(valueOf('object.get({"a": {"b"}}, ["a", "c"], 2)'), bound('2'));
  assert.equal(valueOf('object.get({"a": [10, 20]}, ["a", 1e1], 2)'), bound('2'));
});

test('object.keys is the set of the keys, of whatever type', () => {
  assert.equal(valueOf('object.keys({"a": 1, "b": 2})'), bound('["a","b"]'));
  assert.equal(valueOf('object.keys({1: 1, 2: 2})'), bound('[1,2]'));
  assert.equal(valueOf('object.keys({{"a": 1}: 1, {"b": 2}: 2})'), bound('[{"a":1},{"b":2}]'));
  assert.equal(valueOf('object.keys({{"a"}: 1, {"b"}: 2})'), bound('[["a"],["b"]]'));
  assert.equal(valueOf('object.keys({["a"]: 1, ["b"]: 2})'), bound('[["a"],["b"]]'));
  assert.equal(valueOf('object.keys({})'), bound('[]'));
});

test('a non-object first operand is the eval_type_error, strict', () => {
  const extra = { strict: true, input: '{"obj":"s"}' };
  assert.throws(
    () => valueOf('object.get(input.obj, ["a"], 2)', extra),
    (err) => err.code === 'eval_type_error'
      && err.message === 'object.get: operand 1 must be object but got string',
  );
  assert.throws(
    () => valueOf('object.keys(input.obj)', extra),
    (err) => err.code === 'eval_type_error'
      && err.message === 'object.keys: operand 1 must be object but got string',
  );
});
