# L053-object-subset

`object.subset(super, sub)`, in `src/builtins/object-subset.js`.

Two objects are checked key by key, recursively for nested objects, sets and
arrays under a shared key. Two sets are checked element for element exactly,
with no matching up of nested values. Two arrays need `sub` to appear in
`super` contiguously and in order, exactly. An array `super` against a set
`sub` counts `super`'s elements that are in `sub`, repeats included, as OPA
counts them. Any other pairing is the `eval_type_error` `both arguments
object.subset must be of the same type or array and set`.
