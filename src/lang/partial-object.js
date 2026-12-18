// L010-partial-object: Partial object rules: `p[k] := v if …`, `p[k] if …`, the key conflict
// (DESIGN.md "Rules and documents").

import { treeNodeAt, writtenKey } from '../compiler/modules.js';
import { Env } from '../core/env.js';
import { CODES, RegoError, regoError } from '../core/errors.js';
import { evalBody, evaluate } from '../core/eval.js';
import { defineRule } from '../core/registry.js';
import { refPathText } from '../core/text.js';
import { equal, keyOf, objectOf } from '../core/value.js';
import { baseStep, valueStep, walkData, walkWithStep } from '../eval/eval/lookup.js';
import { nodeDocument } from '../eval/eval/rules.js';

const CONFLICT_MSG = 'object keys must be unique';
const activeStacks = new WeakMap();
const wrappedCaches = new WeakSet();
const refWrappers = new WeakMap();
const objectSubtreeCache = new WeakMap();

function isBuiltinEvalError(err) {
  return err instanceof RegoError && (err.code === CODES.evalType || err.code === CODES.evalBuiltin);
}

function stackOf(ctx) {
  let stack = activeStacks.get(ctx);
  if (stack === undefined) {
    stack = [];
    activeStacks.set(ctx, stack);
  }
  return stack;
}

function ruleLabel(rs) {
  const base = refPathText(rs.path);
  if (rs.kind === 'object') {
    for (const rule of rs.rules) {
      if (rule.key?.kind === 'Var') return `${base}[${rule.key.name}]`;
    }
  }
  return base;
}

function enterRule(rs, ctx) {
  const stack = stackOf(ctx);
  const at = stack.indexOf(rs);
  if (at !== -1) {
    const cycle = [...stack.slice(at), rs].map(ruleLabel).join(' -> ');
    throw regoError(CODES.recursion, `rule ${ruleLabel(rs)} is recursive: ${cycle}`);
  }
  stack.push(rs);
  return stack;
}

function evalKeys(rule, env, ctx) {
  const out = [];
  try {
    for (const pair of evaluate(rule.key, env)) out.push(pair);
  } catch (err) {
    if (isBuiltinEvalError(err)) {
      ctx.builtinErrors.push(err);
      if (ctx.strict) throw err;
    } else {
      throw err;
    }
  }
  return out;
}

function evalValues(rule, env, ctx) {
  if (rule.value === null) return [true];
  const out = [];
  try {
    for (const [v] of evaluate(rule.value, env)) out.push(v);
  } catch (err) {
    if (isBuiltinEvalError(err)) {
      ctx.builtinErrors.push(err);
      if (ctx.strict) throw err;
    } else {
      throw err;
    }
  }
  return out;
}

function insertPair(seen, pairs, k, v) {
  const id = keyOf(k);
  if (seen.has(id)) {
    if (!equal(seen.get(id), v)) throw regoError(CODES.evalConflict, CONFLICT_MSG);
    return;
  }
  seen.set(id, v);
  pairs.push([k, v]);
}

function collectWholeRule(rule, ctx, seen, pairs) {
  for (const env of evalBody(rule.body, Env.of(ctx))) {
    for (const [k, e2] of evalKeys(rule, env, ctx)) {
      for (const v of evalValues(rule, e2, ctx)) insertPair(seen, pairs, k, v);
    }
  }
}

function evalPartialObject(rs, ctx) {
  const stack = enterRule(rs, ctx);
  try {
    const pairs = [];
    const seen = new Map();
    for (const rule of rs.rules) collectWholeRule(rule, ctx, seen, pairs);
    const treeNode = treeNodeAt(ctx.program.tree, rs.path);
    if (treeNode !== undefined && treeNode.children.size > 0) {
      for (const child of treeNode.children.values()) {
        const cv = nodeDocument(child, ctx);
        if (cv !== undefined) insertPair(seen, pairs, child.key, cv);
      }
    }
    return objectOf(pairs);
  } finally {
    stack.pop();
  }
}

function lookupRuleKey(rule, key, ctx, hit) {
  for (const env of evalBody(rule.body, Env.of(ctx))) {
    for (const [k, e2] of evalKeys(rule, env, ctx)) {
      if (!equal(k, key)) continue;
      for (const v of evalValues(rule, e2, ctx)) {
        if (hit.has) {
          if (!equal(hit.value, v)) throw regoError(CODES.evalConflict, CONFLICT_MSG);
        } else {
          hit.has = true;
          hit.value = v;
        }
      }
    }
  }
}

function lookupPartialObject(rs, key, ctx) {
  const stack = enterRule(rs, ctx);
  try {
    const hit = { has: false, value: undefined };
    for (const rule of rs.rules) lookupRuleKey(rule, key, ctx, hit);
    return hit.has ? hit.value : undefined;
  } finally {
    stack.pop();
  }
}

class ObjectRuleCache {
  #ctx;
  #inner;

  constructor(ctx, inner) {
    this.#ctx = ctx;
    this.#inner = inner;
  }

  has(rs) {
    if (this.#inner.has(rs)) return true;
    if (rs !== null && typeof rs === 'object' && rs.kind === 'object') {
      const val = evalPartialObject(rs, this.#ctx);
      this.#inner.set(rs, val);
      return true;
    }
    return false;
  }

  get(rs) {
    return this.#inner.get(rs);
  }

  set(rs, val) {
    this.#inner.set(rs, val);
    return this;
  }

  delete(rs) {
    return this.#inner.delete(rs);
  }

  clear() {
    this.#inner.clear();
  }

  get size() {
    return this.#inner.size;
  }
}

function ensureObjectCache(ctx) {
  if (!wrappedCaches.has(ctx.cache)) {
    const wrapped = new ObjectRuleCache(ctx, ctx.cache);
    wrappedCaches.add(wrapped);
    ctx.cache = wrapped;
  }
}

function hasObjectRule(node) {
  const cached = objectSubtreeCache.get(node);
  if (cached !== undefined) return cached;
  let found = node.rules !== null && node.rules.kind === 'object';
  if (!found) {
    for (const child of node.children.values()) {
      if (hasObjectRule(child)) {
        found = true;
        break;
      }
    }
  }
  objectSubtreeCache.set(node, found);
  return found;
}

function* walkObjectKey(node, base, path, idx, env) {
  for (const [k, e] of evaluate(path[idx], env)) {
    const val = lookupPartialObject(node.rules, k, e.ctx);
    const child = node.children.get(writtenKey(k));
    if (val !== undefined) {
      const cv = child !== undefined ? nodeDocument(child, e.ctx) : undefined;
      if (cv !== undefined && !equal(val, cv)) throw regoError(CODES.evalConflict, CONFLICT_MSG);
      yield* walkWithStep(val, path, idx + 1, e, valueStep);
    } else {
      const baseChild = base !== undefined ? baseStep(base, k) : undefined;
      yield* walkDataObj(path, idx + 1, child, baseChild, e);
    }
  }
}

function* walkDataObj(path, idx, node, base, env) {
  if (node === undefined || idx === path.length || !hasObjectRule(node)) {
    yield* walkData(path, idx, node, base, env);
    return;
  }
  const seg = path[idx];
  const isUnbound = seg.kind === 'Var' && !env.isBound(seg.name);
  if (node.rules !== null) {
    if (node.rules.kind === 'object' && !isUnbound) {
      yield* walkObjectKey(node, base, path, idx, env);
      return;
    }
    yield* walkData(path, idx, node, base, env);
    return;
  }
  if (isUnbound) {
    yield* walkData(path, idx, node, base, env);
    return;
  }
  for (const [k, e] of evaluate(seg, env)) {
    const child = node.children.get(writtenKey(k));
    const baseChild = base !== undefined ? baseStep(base, k) : undefined;
    yield* walkDataObj(path, idx + 1, child, baseChild, e);
  }
}

function wrapRef(origEvalRef) {
  let wrapped = refWrappers.get(origEvalRef);
  if (wrapped !== undefined) return wrapped;
  wrapped = function* evalRefWithPartialObject(node, env) {
    ensureObjectCache(env.ctx);
    if (node.head.kind === 'Var' && node.head.name === 'data' && !env.isBound('data')) {
      yield* walkDataObj(node.path, 0, env.ctx.program.tree, env.ctx.data, env);
      return;
    }
    yield* origEvalRef(node, env);
  };
  refWrappers.set(origEvalRef, wrapped);
  return wrapped;
}

defineRule('object', { value: evalPartialObject, lookup: lookupPartialObject, wrapRef });
