import { decode as msgpackDecode } from '@msgpack/msgpack';

export type NumericFormat =
  | 'int16'
  | 'uint16'
  | 'int32'
  | 'uint32'
  | 'int64'
  | 'uint64'
  | 'float32'
  | 'float64';

export function base64ToBytes(base64?: string | null): Uint8Array | null {
  if (!base64) return null;
  try {
    const bin = atob(base64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function toHexDump(bytes: Uint8Array, width = 16): string {
  const lines: string[] = [];
  for (let base = 0; base < bytes.length; base += width) {
    const chunk = bytes.subarray(base, base + width);
    const hex = Array.from(chunk)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ')
      .padEnd(width * 3 - 1, ' ');
    const ascii = Array.from(chunk)
      .map((b) => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.'))
      .join('');
    lines.push(`${base.toString(16).padStart(8, '0')}  ${hex}  |${ascii}|`);
  }
  return lines.join('\n');
}

export function reinterpret(bytes: Uint8Array, format: NumericFormat, littleEndian: boolean): string {
  if (bytes.length === 0) return 'n/a';
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    switch (format) {
      case 'int16':
        return String(view.getInt16(0, littleEndian));
      case 'uint16':
        return String(view.getUint16(0, littleEndian));
      case 'int32':
        return String(view.getInt32(0, littleEndian));
      case 'uint32':
        return String(view.getUint32(0, littleEndian));
      case 'int64':
        return String(view.getBigInt64(0, littleEndian));
      case 'uint64':
        return String(view.getBigUint64(0, littleEndian));
      case 'float32':
        return String(view.getFloat32(0, littleEndian));
      case 'float64':
        return String(view.getFloat64(0, littleEndian));
      default:
        return 'n/a';
    }
  } catch {
    return 'n/a';
  }
}

export function decodeMsgpack(bytes: Uint8Array): { ok: boolean; text: string } {
  try {
    const value = msgpackDecode(bytes);
    return { ok: true, text: stringifyValue(value) };
  } catch (e) {
    return { ok: false, text: `${e instanceof Error ? e.message : String(e)}` };
  }
}

export function utf8Decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return 'n/a';
  }
}

/** renders a decoded value (msgpack/JSON) as YAML */
export function toYaml(value: unknown, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') {
    return /[:#{}\[\]&*!|>'"%@`,\n]/.test(value) || value === ''
      ? JSON.stringify(value)
      : value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Uint8Array) {
    return Array.from(value)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ');
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        const nested = toYaml(item, indent + 1);
        if (typeof item === 'object' && item !== null && !(item instanceof Uint8Array)) {
          const firstBreak = nested.indexOf('\n');
          const head = firstBreak === -1 ? nested : nested.slice(0, firstBreak);
          const rest = firstBreak === -1 ? '' : `\n${nested.slice(firstBreak + 1)}`;
          return `${pad}- ${head}${rest}`;
        }
        return `${pad}- ${nested}`;
      })
      .join('\n');
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    return entries
      .map(([key, val]) => {
        if (val !== null && typeof val === 'object') {
          return `${pad}${key}:\n${toYaml(val, indent + 1)}`;
        }
        return `${pad}${key}: ${toYaml(val, indent)}`;
      })
      .join('\n');
  }
  return String(value);
}

export function jsonPretty(text?: string | null): string | null {
  if (!text) return null;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return null;
  }
}

export function xmlPretty(text?: string | null): string | null {
  if (!text || !/<[a-zA-Z?]/.test(text)) return null;
  try {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) return null;
    const pad = (level: number) => '  '.repeat(level);
    let out = '';
    let depth = 0;
    const src = text.replace(/>\s+</g, '><').trim();
    const tokens = src.match(/<[^>]+>|[^<]+/g) || [];
    for (const token of tokens) {
      if (/^<\//.test(token)) {
        depth = Math.max(0, depth - 1);
        out += `${pad(depth)}${token}\n`;
      } else if (/^<\?/.test(token)) {
        out += `${token}\n`;
      } else if (/^<[^/][^>]*\/>$/.test(token)) {
        out += `${pad(depth)}${token}\n`;
      } else if (/^</.test(token)) {
        out += `${pad(depth)}${token}\n`;
        depth += 1;
      } else {
        out += `${pad(depth)}${token.trim()}\n`;
      }
    }
    return out.trim();
  } catch {
    return null;
  }
}

export function stringifyValue(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, (_k, v) => (v instanceof Uint8Array ? `[${Array.from(v).join(' ')}]` : v), 2);
  } catch {
    return String(value);
  }
}
