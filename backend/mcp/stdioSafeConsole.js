// mcp/stdioSafeConsole.js
// In a stdio MCP server, stdout carries JSON-RPC frames. Any stray console.log
// (from this process or a dependency) would corrupt the protocol stream, so this
// module — imported FIRST by the server entry — routes log output to stderr.

const toStderr = (...args) => console.error(...args);
console.log = toStderr;
console.info = toStderr;
console.debug = toStderr;
