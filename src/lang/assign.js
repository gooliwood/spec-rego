// L012-assign: `:=` in bodies and queries: local declaration, shadowing in nested bodies
// (DESIGN.md "Leaves"). The `assign` special evaluates the right side and matches the left; the
// `locals` stage renames each local declared by `:=`/`some` apart, keeping the source name
// for messages, and reports the `:=` targets OPA refuses.

import { CODES, compileErrors } from '../core/errors.js';
import { evaluate, match } from '../core/eval.js';
import { RegoNumber } from '../core/number.js';
import { defineSpecial, defineStage } from '../core/registry.js';

// Collect the variable names a pattern term declares, in order. Kept local to this leaf so
// the file does not depend on the base tree's layout.
function patternVars(term, out) {
  if (!term || typeof term !== 'object') return;
  if (term.kind === 'Var') out.push(term.name);
  else if (term.kind === 'Ref' && term.head.kind === 'Var' && term.path.length === 0) out.push(term.head.name);
  else if (term.kind === 'ArrayTerm' || term.kind === 'SetTerm') {
    for (const item of term.items) patternVars(item, out);
  } else if (term.kind === 'ObjectTerm') {
    for (const [, v] of term.entries) patternVars(v, out);
  }
}

// The `assign` special: a composite left side is L013-unify's. A local target is bound, or
// matched when it already holds a value.
function* assignSpecial(call, env) {
  const [lhs, rhs] = call.args;
  if (lhs.kind === 'ObjectTerm') return;
  if (lhs.kind === 'Var' && (lhs.name === 'input' || lhs.name === 'data')) return;
  for (const [val, e] of evaluate(rhs, env)) yield* match(lhs, val, e);
}

defineSpecial('assign', assignSpecial);

// A `:=` call: the modules stage resolved its target to the `assign` builtin.
function isAssignCall(term) {
  return term.kind === 'Call' && (term.target?.name === 'assign' || term.infix === ':=');
}

// The type word OPA's "cannot assign to <type>" uses for a scalar value.
function scalarTypeName(value) {
  if (value instanceof RegoNumber || typeof value === 'number') return 'number';
  if (typeof value === 'string') return 'string';
  if (typeof value === 'boolean') return 'boolean';
  return 'null';
}

// The shape of a `:=` left side: a plain variable, a root document, a scalar, a ref, a call, a
// composite pattern (L013-unify's), or anything else.
function classifyLhs(lhs) {
  if (lhs.kind === 'Var') return { type: 'var', name: lhs.name };
  if (lhs.kind === 'Ref') {
    if (lhs.path.length === 0 && lhs.head.kind === 'Var' && (lhs.head.name === 'input' || lhs.head.name === 'data')) {
      return { type: 'root', name: lhs.head.name };
    }
    return { type: 'ref' };
  }
  if (lhs.kind === 'Scalar') return { type: 'scalar', typename: scalarTypeName(lhs.value) };
  if (lhs.kind === 'Call') return { type: 'call' };
  if (lhs.kind === 'ArrayTerm' || lhs.kind === 'ObjectTerm' || lhs.kind === 'SetTerm') return { type: 'composite' };
  return { type: 'other' };
}

function compileError(st, message) {
  st.errors.push({ code: CODES.compile, message });
}

// The fresh name of a shadowed local: the parser's generated-variable prefix, so a renamed local
// never shows in a result set, with the source name kept after it for messages.
function freshName(st, name) {
  const fresh = `_$${st.counter}_${name}`;
  st.counter += 1;
  return fresh;
}

// Rename every variable of `term` by `scope` (a source name to its runtime name). The source text
// is left alone: it is what messages and result expressions show.
function renameTerm(term, scope) {
  if (!term || typeof term !== 'object') return;
  switch (term.kind) {
    case 'Var': {
      const renamed = scope.get(term.name);
      if (renamed !== undefined) term.name = renamed;
      return;
    }
    case 'Ref':
      renameTerm(term.head, scope);
      for (const seg of term.path) renameTerm(seg, scope);
      return;
    case 'Call':
      renameTerm(term.fn, scope);
      for (const arg of term.args) renameTerm(arg, scope);
      return;
    case 'ArrayTerm':
    case 'SetTerm':
      for (const item of term.items) renameTerm(item, scope);
      return;
    case 'ObjectTerm':
      for (const [k, v] of term.entries) {
        renameTerm(k, scope);
        renameTerm(v, scope);
      }
      return;
    case 'ArrayCompr':
    case 'SetCompr':
      renameTerm(term.term, scope);
      renameBody(term.body, scope, scope);
      return;
    case 'ObjectCompr':
      renameTerm(term.key, scope);
      renameTerm(term.value, scope);
      renameBody(term.body, scope, scope);
      return;
    case 'Template':
      for (const part of term.parts) if (typeof part !== 'string') renameTerm(part, scope);
      return;
    default:
      return;
  }
}

// Rename the variables of a body by `scope`, for terms only (its own declarations are renamed by
// the body's own pass, not here).
function renameBody(body, scope, outer) {
  for (const lit of body) renameLiteral(lit, scope, outer);
}

function renameLiteral(lit, scope, outer) {
  switch (lit.kind) {
    case 'Expr':
      renameTerm(lit.term, scope);
      break;
    case 'Some':
      for (const v of lit.vars) renameTerm(v, scope);
      break;
    case 'SomeIn':
      if (lit.key) renameTerm(lit.key, scope);
      renameTerm(lit.value, scope);
      renameTerm(lit.domain, outer);
      break;
    case 'Every':
      if (lit.key) renameTerm(lit.key, scope);
      renameTerm(lit.value, scope);
      renameTerm(lit.domain, outer);
      renameBody(lit.body, scope, scope);
      break;
    case 'And':
    case 'Or':
      renameBody(lit.left, scope, scope);
      renameBody(lit.right, scope, scope);
      break;
    default:
      break;
  }
  for (const m of lit.with ?? []) renameTerm(m.value, scope);
}

// Whether `term` holds an assign call anywhere inside it (for a negated literal).
function holdsAssign(term) {
  if (!term || typeof term !== 'object') return false;
  if (isAssignCall(term)) return true;
  if (term.kind === 'Ref') {
    return holdsAssign(term.head) || term.path.some((s) => holdsAssign(s));
  }
  if (term.kind === 'Call') {
    return holdsAssign(term.fn) || term.args.some((a) => holdsAssign(a));
  }
  if (term.kind === 'ArrayTerm' || term.kind === 'SetTerm') return term.items.some((i) => holdsAssign(i));
  if (term.kind === 'ObjectTerm') return term.entries.some(([k, v]) => holdsAssign(k) || holdsAssign(v));
  return false;
}

// The declarations of one body: for each literal, the names it declares and, for an assign, the
// left side's shape. An `every`'s key and value belong to its nested body, not this one.
function bodyDeclarations(body, st, ctx) {
  const declared = [];
  for (const lit of body) {
    if (lit.kind === 'Expr' && isAssignCall(lit.term)) {
      const lhs = lit.term.args[0];
      const shape = classifyLhs(lhs);
      if (shape.type === 'scalar' || shape.type === 'ref' || shape.type === 'call') {
        compileError(st, `cannot assign to ${shape.type === 'scalar' ? shape.typename : shape.type}`);
        continue;
      }
      if (shape.type === 'root') {
        if (ctx.inQuery) {
          rewriteQueryAssign(lit);
          declared.push({ name: shape.name, assign: lit });
        } else {
          compileError(st, `variables must not shadow ${shape.name} (use a different variable name)`);
        }
        continue;
      }
      if (shape.type === 'other') continue;
      const names = [];
      patternVars(lhs, names);
      for (const name of names) declared.push({ name, assign: lit });
    } else if (lit.kind === 'Some') {
      for (const v of lit.vars) declared.push({ name: v.name, assign: null });
    } else if (lit.kind === 'SomeIn') {
      const names = [];
      if (lit.key) patternVars(lit.key, names);
      patternVars(lit.value, names);
      for (const name of names) declared.push({ name, assign: null });
    } else if (lit.kind === 'Expr' && lit.negated && holdsAssign(lit.term)) {
      compileError(st, 'cannot assign vars inside negated expression');
    }
  }
  return declared;
}

// A query's `input := ...` or `data := ...`: OPA rewrites the assignment to unification, so the
// local shadows the root document and the result still names it `input` or `data`.
function rewriteQueryAssign(lit) {
  const call = lit.term;
  const lhs = call.args[0];
  call.args[0] = { kind: 'Var', name: lhs.head.name, text: lhs.head.name };
  call.fn = { kind: 'Ref', text: 'eq', head: { kind: 'Var', name: 'eq', text: 'eq' }, path: [] };
  call.target = { kind: 'builtin', name: 'eq' };
  call.infix = '=';
}

// One body, in place: its locals renamed apart from every name an enclosing scope holds.
// `scope` maps enclosing source names to runtime names; `args` is a rule's argument names
// (assigning one is an error); `predeclared` holds names this body already declares.
function processBody(body, scope, ctx, st) {
  const declared = bodyDeclarations(body, st, ctx);
  const runtime = new Map(scope);
  const seen = new Set();
  for (const { name } of declared) {
    if (seen.has(name)) continue;
    seen.add(name);
    if (ctx.predeclared?.has(name)) continue;
    if (ctx.args?.has(name)) {
      compileError(st, `arg ${name} redeclared`);
      continue;
    }
    if (scope.has(name)) {
      runtime.set(name, freshName(st, name));
    } else {
      runtime.set(name, name);
    }
  }
  for (const lit of body) {
    if (lit.kind === 'Every') {
      renameTerm(lit.domain, runtime);
      const nested = new Map(runtime);
      const predeclared = new Set();
      for (const part of [lit.key, lit.value]) {
        if (!part) continue;
        const names = [];
        patternVars(part, names);
        for (const name of names) {
          predeclared.add(name);
          if (nested.has(name)) nested.set(name, freshName(st, name));
          else nested.set(name, name);
        }
      }
      if (lit.key) renameTerm(lit.key, nested);
      renameTerm(lit.value, nested);
      processBody(lit.body, nested, { ...ctx, predeclared }, st);
      for (const m of lit.with ?? []) renameTerm(m.value, runtime);
    } else {
      renameLiteral(lit, runtime, scope);
    }
  }
}

// One rule (and its `else` chain): its arguments are in scope, its head shares the body's scope.
function rewriteRule(rule, st) {
  const args = new Set();
  if (rule.args) {
    for (const a of rule.args) {
      const names = [];
      patternVars(a, names);
      for (const name of names) args.add(name);
    }
    for (const name of args) {
      if (name === 'input' || name === 'data') {
        compileError(st, `args must not shadow ${name} (use a different variable name)`);
      }
    }
  }
  const scope = new Map();
  for (const name of args) scope.set(name, name);
  processBody(rule.body, scope, { args, inQuery: false }, st);
  if (rule.else) rewriteRule(rule.else, st);
}

// rewriteLocals(program): the `locals` stage: each declared local renamed apart, source names kept for messages.
export function rewriteLocals(program) {
  const st = { errors: [], counter: 0 };
  for (const mod of program.modules) {
    for (const rule of mod.rules) rewriteRule(rule, st);
  }
  processBody(program.query, new Map(), { args: null, inQuery: true }, st);
  if (st.errors.length > 0) throw compileErrors(st.errors);
}
defineStage('locals', rewriteLocals);
