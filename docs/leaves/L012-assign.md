# L012-assign

Local declaration with `:=` in bodies and queries, and shadowing in nested bodies.

- `src/lang/assign.js` registers the `assign` special (it evaluates the right side and
  matches the left: a local target is bound, or matched when it already holds a value) and
  the `locals` stage. A composite left side is L013-unify's and is left alone; a scalar,
  ref or call left side is the compile error OPA reports (`cannot assign to <type>`).
- The `locals` stage runs after `modules` (the tree is built and calls are resolved) and
  before `declarations`: it walks every rule (with its `else` chain) and then the query,
  renaming each local declared by `:=` or `some` apart from every name an enclosing scope
  holds, so a nested body may shadow an outer local without changing it. A shadowed local
  is renamed to a fresh generated name (`_$<n>_<source>`), keeping the source name for
  messages; a top-level query or rule-body local keeps its source name, so a result still
  shows it. An `every`'s key and value are predeclared in its nested body, so an assign of
  the same name there is the same local.
- A query `input := ...` or `data := ...` is rewritten to an `eq` call, so the local shadows
  the root document and the result still names it `input` or `data`, as OPA does. In a rule
  body the same assignment is the error `variables must not shadow input/data (use a
  different variable name)`; a body assign of a function argument is `arg <name>
  redeclared`; a function argument named `input` or `data` is `args must not shadow <name>
  (use a different variable name)`; an assign inside a negated literal is `cannot assign
  vars inside negated expression`.
- Errors are collected in walk order and reported together as one `compileErrors` error.
