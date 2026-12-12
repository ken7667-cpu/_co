/**
 * SymbolTable.js - Two-level symbol table (class scope + subroutine scope)
 * for the Nand2Tetris Jack compiler.
 * 使用 Gemini 輔助製作
 */

'use strict';

const SymbolKind = Object.freeze({
  STATIC: 'STATIC',
  FIELD: 'FIELD',
  ARG: 'ARG',
  VAR: 'VAR',
  NONE: 'NONE',
});

const KIND_TO_SEGMENT = Object.freeze({
  [SymbolKind.STATIC]: 'static',
  [SymbolKind.FIELD]: 'this',
  [SymbolKind.ARG]: 'argument',
  [SymbolKind.VAR]: 'local',
});

class SymbolTable {
  constructor() {
    this.classScope = new Map();
    this.subroutineScope = new Map();
    this.counts = {
      [SymbolKind.STATIC]: 0,
      [SymbolKind.FIELD]: 0,
      [SymbolKind.ARG]: 0,
      [SymbolKind.VAR]: 0,
    };
  }

  /**
   * Reset subroutine-level scope for a new method/function/constructor.
   */
  startSubroutine() {
    this.subroutineScope.clear();
    this.counts[SymbolKind.ARG] = 0;
    this.counts[SymbolKind.VAR] = 0;
  }

  /**
   * Define a new identifier in the appropriate scope.
   * @param {string} name
   * @param {string} type
   * @param {'STATIC'|'FIELD'|'ARG'|'VAR'} kind
   */
  define(name, type, kind) {
    const index = this.counts[kind];
    if (index === undefined) {
      throw new Error(`Invalid symbol kind: ${kind}`);
    }
    const entry = { type, kind, index };
    if (kind === SymbolKind.STATIC || kind === SymbolKind.FIELD) {
      this.classScope.set(name, entry);
    } else {
      this.subroutineScope.set(name, entry);
    }
    this.counts[kind] = index + 1;
  }

  /**
   * Return the number of variables of the given kind in the current scope.
   * @param {'STATIC'|'FIELD'|'ARG'|'VAR'} kind
   * @returns {number}
   */
  varCount(kind) {
    return this.counts[kind] ?? 0;
  }

  /**
   * Look up a symbol in subroutine scope first, then class scope.
   * @param {string} name
   * @returns {{type: string, kind: string, index: number}|null}
   */
  lookup(name) {
    if (this.subroutineScope.has(name)) {
      return this.subroutineScope.get(name);
    }
    if (this.classScope.has(name)) {
      return this.classScope.get(name);
    }
    return null;
  }

  kindOf(name) {
    const entry = this.lookup(name);
    return entry ? entry.kind : SymbolKind.NONE;
  }

  typeOf(name) {
    const entry = this.lookup(name);
    return entry ? entry.type : null;
  }

  indexOf(name) {
    const entry = this.lookup(name);
    return entry ? entry.index : -1;
  }

  segmentOf(name) {
    const entry = this.lookup(name);
    return entry ? KIND_TO_SEGMENT[entry.kind] : null;
  }
}

module.exports = { SymbolTable, SymbolKind };
