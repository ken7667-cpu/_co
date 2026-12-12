/**
 * JackTokenizer.js - Lexical analyzer for the Nand2Tetris Jack language.
 * 使用 Gemini 輔助製作
 */

'use strict';

const KEYWORDS = new Set([
  'class', 'constructor', 'function', 'method',
  'field', 'static', 'var',
  'int', 'char', 'boolean', 'void',
  'true', 'false', 'null', 'this',
  'let', 'do', 'if', 'else', 'while', 'return',
]);

const SYMBOLS = new Set([
  '{', '}', '(', ')', '[', ']', '.', ',', ';',
  '+', '-', '*', '/', '&', '|', '<', '>', '=', '~',
]);

const TokenType = Object.freeze({
  KEYWORD: 'KEYWORD',
  SYMBOL: 'SYMBOL',
  IDENTIFIER: 'IDENTIFIER',
  INT_CONST: 'INT_CONST',
  STRING_CONST: 'STRING_CONST',
});

class JackTokenizer {
  /**
   * @param {string} source - Raw Jack source code.
   */
  constructor(source) {
    this.tokens = JackTokenizer.tokenize(source);
    this.cursor = -1;
    this.current = null;
  }

  /**
   * Tokenize Jack source code into an array of { type, value } objects.
   * @param {string} source
   * @returns {Array<{type: string, value: string|number}>}
   */
  static tokenize(source) {
    const tokens = [];
    const len = source.length;
    let i = 0;

    while (i < len) {
      const ch = source[i];

      // Whitespace
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
        i++;
        continue;
      }

      // Line comment //
      if (ch === '/' && i + 1 < len && source[i + 1] === '/') {
        i += 2;
        while (i < len && source[i] !== '\n') {
          i++;
        }
        continue;
      }

      // Block comment /* ... */ or /** ... */
      if (ch === '/' && i + 1 < len && source[i + 1] === '*') {
        i += 2;
        while (i + 1 < len && !(source[i] === '*' && source[i + 1] === '/')) {
          i++;
        }
        i += 2;
        continue;
      }

      // String constant "..."
      if (ch === '"') {
        i++;
        let str = '';
        while (i < len && source[i] !== '"' && source[i] !== '\n') {
          str += source[i];
          i++;
        }
        if (source[i] !== '"') {
          throw new SyntaxError('Unterminated string literal');
        }
        i++; // skip closing quote
        tokens.push({ type: TokenType.STRING_CONST, value: str });
        continue;
      }

      // Symbol
      if (SYMBOLS.has(ch)) {
        tokens.push({ type: TokenType.SYMBOL, value: ch });
        i++;
        continue;
      }

      // Integer constant
      if (ch >= '0' && ch <= '9') {
        let numStr = '';
        while (i < len && source[i] >= '0' && source[i] <= '9') {
          numStr += source[i];
          i++;
        }
        const num = Number.parseInt(numStr, 10);
        if (num < 0 || num > 32767) {
          throw new SyntaxError(`Integer constant out of range (0..32767): ${numStr}`);
        }
        tokens.push({ type: TokenType.INT_CONST, value: num });
        continue;
      }

      // Identifier or Keyword
      if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
        let ident = '';
        while (
          i < len &&
          ((source[i] >= 'a' && source[i] <= 'z') ||
            (source[i] >= 'A' && source[i] <= 'Z') ||
            (source[i] >= '0' && source[i] <= '9') ||
            source[i] === '_')
        ) {
          ident += source[i];
          i++;
        }
        if (KEYWORDS.has(ident)) {
          tokens.push({ type: TokenType.KEYWORD, value: ident });
        } else {
          tokens.push({ type: TokenType.IDENTIFIER, value: ident });
        }
        continue;
      }

      throw new SyntaxError(`Unexpected character: ${JSON.stringify(ch)}`);
    }

    return tokens;
  }

  hasMoreTokens() {
    return this.cursor + 1 < this.tokens.length;
  }

  advance() {
    if (!this.hasMoreTokens()) {
      throw new Error('No more tokens');
    }
    this.cursor++;
    this.current = this.tokens[this.cursor];
    return this.current;
  }

  peek(offset = 1) {
    const idx = this.cursor + offset;
    if (idx < 0 || idx >= this.tokens.length) {
      return null;
    }
    return this.tokens[idx];
  }

  tokenType() {
    return this.current.type;
  }

  keyWord() {
    return this.current.value;
  }

  symbol() {
    return this.current.value;
  }

  identifier() {
    return this.current.value;
  }

  intVal() {
    return this.current.value;
  }

  stringVal() {
    return this.current.value;
  }
}

module.exports = { JackTokenizer, TokenType };
