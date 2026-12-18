// L009-partial-set: Multi-value rules: `p contains x if …`, the set of every body's values
// (DESIGN.md "Rules and documents").

import { Env } from '../core/env.js';
import { CODES, RegoError, regoError } from '../core/errors.js';
import { evalBody, evaluate } from '../core/eval.js';
import { defineRule } from '../core/registry.js';
import { refPathText } from '../core/text.js';
import { setOf } from '../core/value.js';

const activeStacks = new WeakMap();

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

function evalRuleKey(keyTerm, env, ctx, values) {
  try {
    for (const [v] of evaluate(keyTerm, env)) values.push(v);
  } catch (err) {
    if (isBuiltinEvalError(err)) {
      ctx.builtinErrors.push(err);
      if (ctx.strict) throw err;
    } else {
      throw err;
    }
  }
}

function collectRuleValues(rule, ctx, values) {
  try {
    for (const env of evalBody(rule.body, Env.of(ctx))) {
      evalRuleKey(rule.key, env, ctx, values);
    }
  } catch (err) {
    if (isBuiltinEvalError(err)) {
      ctx.builtinErrors.push(err);
      if (ctx.strict) throw err;
    } else {
      throw err;
    }
  }
}

function evalPartialSet(rs, ctx) {
  const stack = stackOf(ctx);
  const at = stack.indexOf(rs);
  if (at !== -1) {
    const cycle = [...stack.slice(at), rs].map((s) => refPathText(s.path)).join(' -> ');
    throw regoError(CODES.recursion, `rule ${refPathText(rs.path)} is recursive: ${cycle}`);
  }
  stack.push(rs);
  try {
    const values = [];
    for (const rule of rs.rules) collectRuleValues(rule, ctx, values);
    return setOf(values);
  } finally {
    stack.pop();
  }
}

defineRule('set', { value: evalPartialSet });
