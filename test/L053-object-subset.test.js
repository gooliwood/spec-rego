// L053-object-subset: object.subset (DESIGN.md "Leaves").

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rego } from '../src/index.js';

const run = (modules, query, extra = {}) => rego({ modules, query, ...extra });
const bound = (value) =>
  `[{"bindings":{"x":${value}},"expressions":[{"text":"x := data.test.p","value":true}]}]`;
const valueOf = (expr, extra = {}) => run([`package test\np := ${expr}`], 'x := data.test.p', extra);

test('two objects, recursively, sets and arrays nested under keys', () => {
  assert.equal(valueOf('object.subset({"a": 5, "b": 7, "c": 15}, {"a": 5})'), bound('true'));
  assert.equal(valueOf('object.subset({"a": 5}, {"a": 5, "b": 7})'), bound('false'));
  assert.equal(valueOf('object.subset({"a": 5, "b": 7}, {"a": 5, "b": 10})'), bound('false'));
  assert.equal(
    valueOf('object.subset({"n": {"x": 10, "y": 15, "z": 20}}, {"n": {"x": 10, "y": 15}})'),
    bound('true'),
  );
  assert.equal(
    valueOf('object.subset({"s": {1, 2, 3, 4}, "a": [6, 7, 8, 9]}, {"s": {4, 1}, "a": [6, 7]})'),
    bound('true'),
  );
  assert.equal(valueOf('object.subset({"a": [1, 2]}, {"a": {1}})'), bound('false'));
  assert.equal(valueOf('object.subset({}, {})'), bound('true'));
});

test('two sets, exactly, with no matching up of nested values', () => {
  assert.equal(valueOf('object.subset({1, 2, 3}, {3, 2})'), bound('true'));
  assert.equal(valueOf('object.subset({3, 2}, {1, 2, 3})'), bound('false'));
  assert.equal(valueOf('object.subset({1, 2, 3, {"a", "b", "c"}}, {3, 2, {"a", "b", "c"}})'), bound('true'));
  assert.equal(valueOf('object.subset({1, 2, 3, {"a", "b", "c"}}, {3, 2, {"a", "b"}})'), bound('false'));
  assert.equal(valueOf('object.subset({1}, set())'), bound('true'));
});

test('two arrays, contiguously and in order, exactly', () => {
  assert.equal(valueOf('object.subset([1, 2, 3, 4, 5, 6], [3, 4, 5])'), bound('true'));
  assert.equal(valueOf('object.subset([1, 2, 3, 4, 5, 6], [1, 3])'), bound('false'));
  assert.equal(valueOf('object.subset([1, 2, 3, 4, 5, 6], [4, 5, 6, 8])'), bound('false'));
  assert.equal(valueOf('object.subset([1, 1, 2], [1, 2])'), bound('true'));
  assert.equal(valueOf('object.subset([], [])'), bound('true'));
  assert.equal(valueOf('object.subset([{"a": 1, "b": 2}], [{"a": 1}])'), bound('false'));
});

test('an array super and a set sub, repeats in the array counted as OPA counts them', () => {
  assert.equal(valueOf('object.subset([1, 2, 3, 4, 5, 6], {4, 3, 2})'), bound('true'));
  assert.equal(valueOf('object.subset([1, 2, 3, 4, 5, 6], {9, 8, 7})'), bound('false'));
  assert.equal(valueOf('object.subset([1, 1], {1, 2})'), bound('true'));
  assert.equal(valueOf('object.subset([], set())'), bound('false'));
  assert.equal(valueOf('object.subset([1], set())'), bound('true'));
});

test('any other pairing is the eval_type_error, strict', () => {
  const extra = { strict: true, input: '{"a":[1,2]}' };
  for (const expr of [
    'object.subset({1, 2}, [1])',
    'object.subset({"a": 1}, [1])',
    'object.subset(input.a, {"a": 1})',
  ]) {
    assert.throws(
      () => valueOf(expr, extra),
      (err) => err.code === 'eval_type_error'
        && err.message === 'both arguments object.subset must be of the same type or array and set',
    );
  }
});
