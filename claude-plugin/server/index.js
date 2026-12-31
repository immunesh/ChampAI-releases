// Cuelyte's MCP server for Claude: lets Claude read the user's own meeting notes.
// Claude starts it and they exchange one JSON message per line over stdin and
// stdout (https://modelcontextprotocol.io). No packages, no network, no writing:
// it reads one file, notes.json, which the Cuelyte AI app keeps on this computer.
//
// stdout belongs to the protocol, so everything we log goes to stderr.

const readline = require('readline')
const { version } = require('../.claude-plugin/plugin.json')
const { TOOLS } = require('./tools')
const { INSTRUCTIONS, runTool, startupLine } = require('./run')
const { jsonSchema, readInput } = require('./schema')

const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

const METHODS = {
  initialize: ({ protocolVersion } = {}) => ({
    protocolVersion: PROTOCOL_VERSIONS.includes(protocolVersion) ? protocolVersion : PROTOCOL_VERSIONS[0],
    capabilities: { tools: {} },
    serverInfo: { name: 'cuelyte', title: 'Cuelyte AI meetings', version },
    instructions: INSTRUCTIONS,
  }),
  ping: () => ({}),
  'tools/list': () => ({
    tools: TOOLS.map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: jsonSchema(tool.input),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    })),
  }),
  'tools/call': ({ name, arguments: values } = {}) => {
    const tool = TOOLS.find((t) => t.name === name)
    if (!tool) throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32602 })
    let input
    try { input = readInput(tool.input, values) } catch (e) { return { content: [{ type: 'text', text: e.message }], isError: true } }
    return runTool(tool, input)
  },
}

/** The answer to one line from Claude, or null when it needs none. */
function answer(line) {
  let message
  try { message = JSON.parse(line) } catch { return { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Not valid JSON' } } }
  if (!message || typeof message !== 'object' || typeof message.method !== 'string') return null
  const { id, method, params } = message
  if (id === undefined || id === null) return null   // a notification
  try {
    if (!Object.hasOwn(METHODS, method)) throw Object.assign(new Error(`Unknown method: ${method}`), { code: -32601 })
    return { jsonrpc: '2.0', id, result: METHODS[method](params || {}) }
  } catch (e) {
    return { jsonrpc: '2.0', id, error: { code: e.code || -32603, message: e.message } }
  }
}

console.error(startupLine(version))
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const reply = line.trim() && answer(line)
  if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`)
})
