// mcp/schemaConverter.js
// Converts MCP tool definitions (JSON Schema `inputSchema`) into Gemini
// `functionDeclarations` (OpenAPI-subset `Schema` objects used by @google/genai).
//
// Gemini accepts only a subset of JSON Schema, so this keeps the supported
// keywords, upper-cases types, folds `["x","null"]` / `anyOf null` into
// `nullable`, and drops everything else ($schema, additionalProperties, ...).

const TYPE_MAP = {
  string: 'STRING',
  number: 'NUMBER',
  integer: 'INTEGER',
  boolean: 'BOOLEAN',
  array: 'ARRAY',
  object: 'OBJECT',
};

const SAFE_BOUND = 1e12;

// Credentials travel in MCP `_meta`, never as arguments. If a tool schema ever grew one of
// these fields by mistake, it is dropped here before Gemini can see it.
const INTERNAL_FIELDS = new Set(['_meta', 'auth', 'accessToken', 'access_token', 'refreshToken', 'refresh_token', 'idToken', 'id_token', 'credentials', 'ownerSub']);

/**
 * Recursively converts one JSON Schema node into a Gemini Schema node.
 * @param {object} node
 * @param {number} depth - recursion guard
 */
export function jsonSchemaToGeminiSchema(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 12) return { type: 'STRING' };

  // anyOf / oneOf with a null branch → nullable single type
  const union = node.anyOf || node.oneOf;
  if (Array.isArray(union)) {
    const nonNull = union.filter((s) => s && s.type !== 'null');
    const hasNull = nonNull.length !== union.length;
    if (nonNull.length === 1) {
      const inner = jsonSchemaToGeminiSchema({ ...nonNull[0], description: node.description ?? nonNull[0].description }, depth + 1);
      if (hasNull) inner.nullable = true;
      return inner;
    }
    const out = { anyOf: nonNull.map((s) => jsonSchemaToGeminiSchema(s, depth + 1)) };
    if (node.description) out.description = node.description;
    if (hasNull) out.nullable = true;
    return out;
  }

  let rawType = node.type;
  let nullable = false;
  if (Array.isArray(rawType)) {
    nullable = rawType.includes('null');
    rawType = rawType.find((t) => t !== 'null');
  }
  if (!rawType) {
    if (node.properties) rawType = 'object';
    else if (node.items) rawType = 'array';
    else if (Array.isArray(node.enum)) rawType = 'string';
    else rawType = 'string';
  }

  const out = { type: TYPE_MAP[rawType] || 'STRING' };
  if (nullable) out.nullable = true;
  if (typeof node.description === 'string' && node.description) out.description = node.description;

  if (Array.isArray(node.enum) && node.enum.length) {
    out.enum = node.enum.filter((v) => v !== null).map(String);
    out.type = 'STRING';
  }

  if (out.type === 'OBJECT') {
    const props = node.properties || {};
    const converted = {};
    for (const [key, value] of Object.entries(props)) {
      if (INTERNAL_FIELDS.has(key)) continue;
      converted[key] = jsonSchemaToGeminiSchema(value, depth + 1);
    }
    out.properties = converted;
    const required = Array.isArray(node.required) ? node.required.filter((k) => k in converted) : [];
    if (required.length) out.required = required;
  }

  if (out.type === 'ARRAY') {
    out.items = jsonSchemaToGeminiSchema(node.items || { type: 'string' }, depth + 1);
    if (Number.isInteger(node.minItems)) out.minItems = String(node.minItems);
    if (Number.isInteger(node.maxItems)) out.maxItems = String(node.maxItems);
  }

  if (out.type === 'STRING') {
    if (Number.isInteger(node.minLength)) out.minLength = String(node.minLength);
    if (Number.isInteger(node.maxLength)) out.maxLength = String(node.maxLength);
  }

  if (out.type === 'NUMBER' || out.type === 'INTEGER') {
    if (typeof node.minimum === 'number' && Math.abs(node.minimum) < SAFE_BOUND) out.minimum = node.minimum;
    if (typeof node.maximum === 'number' && Math.abs(node.maximum) < SAFE_BOUND) out.maximum = node.maximum;
  }

  return out;
}

/**
 * Converts MCP `listTools().tools` into Gemini function declarations.
 * @param {Array<{name:string, description?:string, inputSchema?:object}>} tools
 */
export function mcpToolsToFunctionDeclarations(tools) {
  return (tools || []).map((tool) => {
    const parameters = jsonSchemaToGeminiSchema(tool.inputSchema || { type: 'object', properties: {} });
    if (parameters.type !== 'OBJECT') {
      return { name: tool.name, description: tool.description || '', parameters: { type: 'OBJECT', properties: {} } };
    }
    return {
      name: tool.name,
      description: tool.description || '',
      parameters,
    };
  });
}
