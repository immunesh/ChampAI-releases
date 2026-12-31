// The few input checks the tools need, written like the zod package so tools.js
// is the same here as in our desktop extension, but with nothing to install.
// Each type has json (its JSON Schema, shown to Claude) and read(value, name),
// which returns the value, with its default, or throws a message Claude can act on.

class Type {
  constructor(json, check) { this.json = json; this.check = check; this.needed = true }
  copy(changes, json) { return Object.assign(Object.create(Type.prototype), this, changes, { json: { ...this.json, ...json } }) }
  also(json, ok, problem) {
    const before = this.check
    return this.copy({ check: (v) => before(v) || (ok(v) ? null : problem) }, json)
  }
  optional() { return this.copy({ needed: false }) }
  default(value) { return this.copy({ needed: false, fallback: value }, { default: value }) }
  describe(description) { return this.copy({}, { description }) }
  int() { return this.also({ type: 'integer' }, Number.isSafeInteger, 'must be a whole number') }
  min(n) {
    const text = this.json.type === 'string'
    return this.also({ [text ? 'minLength' : 'minimum']: n }, (v) => (text ? v.length : v) >= n, text ? 'must not be empty' : `must be ${n} or more`)
  }
  max(n) { return this.also({ maximum: n }, (v) => v <= n, `must be ${n} or less`) }
  read(value, name) {
    if (value === undefined) {
      if (this.needed) throw new Error(`"${name}" is missing.`)
      return this.fallback
    }
    const problem = this.check(value)
    if (problem) throw new Error(`"${name}" ${problem}.`)
    return value
  }
}

const typed = (type) => new Type({ type }, (v) => (typeof v === type && !Number.isNaN(v) ? null : `must be a ${type}`))

const z = {
  string: () => typed('string'),
  number: () => typed('number'),
  boolean: () => typed('boolean'),
  enum: (values) => new Type({ type: 'string', enum: values }, (v) => (values.includes(v) ? null : `must be one of: ${values.join(', ')}`)),
  union: (types) => new Type({ type: types.map((t) => t.json.type) }, (v) => (types.some((t) => !t.check(v)) ? null : 'has the wrong type')),
}

/** The JSON Schema of a tool's inputs. */
function jsonSchema(input) {
  return {
    type: 'object',
    properties: Object.fromEntries(Object.entries(input).map(([name, t]) => [name, t.json])),
    required: Object.keys(input).filter((name) => input[name].needed),
  }
}

/** The inputs Claude sent, checked. Inputs the tool does not have are left out. */
function readInput(input, values) {
  const given = values && typeof values === 'object' ? values : {}
  return Object.fromEntries(Object.entries(input).map(([name, t]) => [name, t.read(given[name], name)]))
}

module.exports = { z, jsonSchema, readInput }
