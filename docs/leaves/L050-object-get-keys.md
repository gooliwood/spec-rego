# L050-object-get-keys

`object.get(object, key, default)` and `object.keys(object)`, in
`src/builtins/object-get-keys.js`.

A non-array `key` is looked up as it stands, any value serving as a key; an
array `key` is a path, each element stepping into an object by key, into an
array by index (read from the number's text: `1.0` is an index, `1e1` is
not), or into a set by membership, giving the element itself. A step that cannot be taken gives the default, never
an error; the empty path gives the object itself. `object.keys` is the set of
the object's keys. A non-object first operand is the `eval_type_error`
`object.get: operand 1 must be object but got <type>` (likewise
`object.keys`).
