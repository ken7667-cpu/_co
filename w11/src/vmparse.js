/**
 * VM Parser for Nand2Tetris Chapters 7 & 8.
 * Parses .vm source text into structured command objects.
 */

export const CommandType = Object.freeze({
  C_ARITHMETIC: 'C_ARITHMETIC',
  C_PUSH: 'C_PUSH',
  C_POP: 'C_POP',
  C_LABEL: 'C_LABEL',
  C_GOTO: 'C_GOTO',
  C_IF: 'C_IF',
  C_FUNCTION: 'C_FUNCTION',
  C_RETURN: 'C_RETURN',
  C_CALL: 'C_CALL',
});

const ARITHMETIC_CMDS = new Set([
  'add', 'sub', 'neg',
  'eq', 'gt', 'lt',
  'and', 'or', 'not',
]);

/**
 * Strip inline // comments and trim whitespace.
 * @param {string} line
 * @returns {string}
 */
export function cleanLine(line) {
  const commentIdx = line.indexOf('//');
  const withoutComment = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  return withoutComment.trim();
}

/**
 * Parse a single cleaned VM instruction line.
 * @param {string} trimmed
 * @param {number} lineNumber
 * @returns {{ type: string, cmd: string, arg1: string, arg2: number | null, lineNumber: number, raw: string }}
 */
export function parseLine(trimmed, lineNumber = 0) {
  const parts = trimmed.split(/\s+/);
  const cmd = parts[0];

  if (ARITHMETIC_CMDS.has(cmd)) {
    if (parts.length !== 1) {
      throw new Error(`Line ${lineNumber}: arithmetic command "${cmd}" takes no arguments`);
    }
    return { type: CommandType.C_ARITHMETIC, cmd, arg1: cmd, arg2: null, lineNumber, raw: trimmed };
  }

  if (cmd === 'return') {
    if (parts.length !== 1) {
      throw new Error(`Line ${lineNumber}: "return" takes no arguments`);
    }
    return { type: CommandType.C_RETURN, cmd, arg1: '', arg2: null, lineNumber, raw: trimmed };
  }

  if (cmd === 'label' || cmd === 'goto' || cmd === 'if-goto') {
    if (parts.length !== 2) {
      throw new Error(`Line ${lineNumber}: "${cmd}" requires exactly 1 argument`);
    }
    const type =
      cmd === 'label' ? CommandType.C_LABEL :
      cmd === 'goto' ? CommandType.C_GOTO :
      CommandType.C_IF;
    return { type, cmd, arg1: parts[1], arg2: null, lineNumber, raw: trimmed };
  }

  if (cmd === 'push' || cmd === 'pop' || cmd === 'function' || cmd === 'call') {
    if (parts.length !== 3) {
      throw new Error(`Line ${lineNumber}: "${cmd}" requires exactly 2 arguments`);
    }
    const index = Number(parts[2]);
    if (!Number.isInteger(index) || index < 0) {
      throw new Error(`Line ${lineNumber}: invalid non-negative integer argument "${parts[2]}" for "${cmd}"`);
    }
    const type =
      cmd === 'push' ? CommandType.C_PUSH :
      cmd === 'pop' ? CommandType.C_POP :
      cmd === 'function' ? CommandType.C_FUNCTION :
      CommandType.C_CALL;
    return { type, cmd, arg1: parts[1], arg2: index, lineNumber, raw: trimmed };
  }

  throw new Error(`Line ${lineNumber}: unknown VM command "${cmd}"`);
}

/**
 * Parse an entire .vm file string into an array of command objects.
 * @param {string} source
 * @returns {Array<ReturnType<typeof parseLine>>}
 */
export function parseVM(source) {
  const commands = [];
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const cleaned = cleanLine(lines[i]);
    if (cleaned.length === 0) continue;
    commands.push(parseLine(cleaned, i + 1));
  }
  return commands;
}
