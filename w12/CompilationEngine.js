/**
 * CompilationEngine.js - Recursive-descent parser and VM code generator
 * for the Nand2Tetris Jack language (Project 11).
 * 使用 Gemini 輔助製作
 */

'use strict';

const { TokenType } = require('./JackTokenizer');
const { SymbolTable, SymbolKind } = require('./SymbolTable');

const BINARY_OP_COMMANDS = Object.freeze({
  '+': { type: 'arith', cmd: 'add' },
  '-': { type: 'arith', cmd: 'sub' },
  '&': { type: 'arith', cmd: 'and' },
  '|': { type: 'arith', cmd: 'or' },
  '<': { type: 'arith', cmd: 'lt' },
  '>': { type: 'arith', cmd: 'gt' },
  '=': { type: 'arith', cmd: 'eq' },
  '*': { type: 'call', name: 'Math.multiply', nArgs: 2 },
  '/': { type: 'call', name: 'Math.divide', nArgs: 2 },
});

const UNARY_OP_COMMANDS = Object.freeze({
  '-': 'neg',
  '~': 'not',
});

class CompilationEngine {
  /**
   * @param {import('./JackTokenizer').JackTokenizer} tokenizer
   * @param {import('./VMWriter').VMWriter} vmWriter
   */
  constructor(tokenizer, vmWriter) {
    this.tokenizer = tokenizer;
    this.vm = vmWriter;
    this.symbols = new SymbolTable();
    this.className = '';
    this.labelCounter = 0;
  }

  nextLabel(prefix) {
    const id = this.labelCounter++;
    return `${prefix}_${id}`;
  }

  eat(expectedType, expectedValue = null) {
    if (!this.tokenizer.hasMoreTokens()) {
      throw new SyntaxError(`Unexpected end of input, expected ${expectedType} ${expectedValue ?? ''}`);
    }
    const tok = this.tokenizer.advance();
    if (tok.type !== expectedType) {
      throw new SyntaxError(
        `Expected token type ${expectedType} (${expectedValue ?? 'any'}), got ${tok.type} (${tok.value})`
      );
    }
    if (expectedValue !== null && tok.value !== expectedValue) {
      throw new SyntaxError(`Expected '${expectedValue}', got '${tok.value}'`);
    }
    return tok.value;
  }

  eatType() {
    const next = this.tokenizer.peek();
    if (!next) {
      throw new SyntaxError('Unexpected end of input while expecting type');
    }
    if (
      next.type === TokenType.KEYWORD &&
      (next.value === 'int' || next.value === 'char' || next.value === 'boolean')
    ) {
      return this.eat(TokenType.KEYWORD);
    }
    return this.eat(TokenType.IDENTIFIER);
  }

  peekIs(type, value = null) {
    const next = this.tokenizer.peek();
    if (!next || next.type !== type) {
      return false;
    }
    return value === null || next.value === value;
  }

  /**
   * class: 'class' className '{' classVarDec* subroutineDec* '}'
   */
  compileClass() {
    this.eat(TokenType.KEYWORD, 'class');
    this.className = this.eat(TokenType.IDENTIFIER);
    this.eat(TokenType.SYMBOL, '{');

    while (this.peekIs(TokenType.KEYWORD, 'static') || this.peekIs(TokenType.KEYWORD, 'field')) {
      this.compileClassVarDec();
    }

    while (
      this.peekIs(TokenType.KEYWORD, 'constructor') ||
      this.peekIs(TokenType.KEYWORD, 'function') ||
      this.peekIs(TokenType.KEYWORD, 'method')
    ) {
      this.compileSubroutine();
    }

    this.eat(TokenType.SYMBOL, '}');
  }

  /**
   * classVarDec: ('static' | 'field') type varName (',' varName)* ';'
   */
  compileClassVarDec() {
    const kindKw = this.eat(TokenType.KEYWORD);
    const kind = kindKw === 'static' ? SymbolKind.STATIC : SymbolKind.FIELD;
    const type = this.eatType();

    const firstName = this.eat(TokenType.IDENTIFIER);
    this.symbols.define(firstName, type, kind);

    while (this.peekIs(TokenType.SYMBOL, ',')) {
      this.eat(TokenType.SYMBOL, ',');
      const name = this.eat(TokenType.IDENTIFIER);
      this.symbols.define(name, type, kind);
    }

    this.eat(TokenType.SYMBOL, ';');
  }

  /**
   * subroutineDec: ('constructor' | 'function' | 'method') ('void' | type) subroutineName '(' parameterList ')' subroutineBody
   */
  compileSubroutine() {
    this.symbols.startSubroutine();

    const subKind = this.eat(TokenType.KEYWORD); // constructor | function | method
    if (this.peekIs(TokenType.KEYWORD, 'void')) {
      this.eat(TokenType.KEYWORD, 'void');
    } else {
      this.eatType();
    }

    const subName = this.eat(TokenType.IDENTIFIER);

    if (subKind === 'method') {
      this.symbols.define('this', this.className, SymbolKind.ARG);
    }

    this.eat(TokenType.SYMBOL, '(');
    this.compileParameterList();
    this.eat(TokenType.SYMBOL, ')');

    this.compileSubroutineBody(subKind, subName);
  }

  /**
   * parameterList: ((type varName) (',' type varName)*)?
   */
  compileParameterList() {
    if (this.peekIs(TokenType.SYMBOL, ')')) {
      return;
    }

    const firstType = this.eatType();
    const firstName = this.eat(TokenType.IDENTIFIER);
    this.symbols.define(firstName, firstType, SymbolKind.ARG);

    while (this.peekIs(TokenType.SYMBOL, ',')) {
      this.eat(TokenType.SYMBOL, ',');
      const type = this.eatType();
      const name = this.eat(TokenType.IDENTIFIER);
      this.symbols.define(name, type, SymbolKind.ARG);
    }
  }

  /**
   * subroutineBody: '{' varDec* statements '}'
   */
  compileSubroutineBody(subKind, subName) {
    this.eat(TokenType.SYMBOL, '{');

    while (this.peekIs(TokenType.KEYWORD, 'var')) {
      this.compileVarDec();
    }

    const nLocals = this.symbols.varCount(SymbolKind.VAR);
    this.vm.writeFunction(`${this.className}.${subName}`, nLocals);

    if (subKind === 'constructor') {
      const nFields = this.symbols.varCount(SymbolKind.FIELD);
      this.vm.writePush('constant', nFields);
      this.vm.writeCall('Memory.alloc', 1);
      this.vm.writePop('pointer', 0);
    } else if (subKind === 'method') {
      this.vm.writePush('argument', 0);
      this.vm.writePop('pointer', 0);
    }

    this.compileStatements();
    this.eat(TokenType.SYMBOL, '}');
  }

  /**
   * varDec: 'var' type varName (',' varName)* ';'
   */
  compileVarDec() {
    this.eat(TokenType.KEYWORD, 'var');
    const type = this.eatType();
    const firstName = this.eat(TokenType.IDENTIFIER);
    this.symbols.define(firstName, type, SymbolKind.VAR);

    while (this.peekIs(TokenType.SYMBOL, ',')) {
      this.eat(TokenType.SYMBOL, ',');
      const name = this.eat(TokenType.IDENTIFIER);
      this.symbols.define(name, type, SymbolKind.VAR);
    }

    this.eat(TokenType.SYMBOL, ';');
  }

  /**
   * statements: statement*
   */
  compileStatements() {
    while (true) {
      if (this.peekIs(TokenType.KEYWORD, 'let')) {
        this.compileLet();
      } else if (this.peekIs(TokenType.KEYWORD, 'if')) {
        this.compileIf();
      } else if (this.peekIs(TokenType.KEYWORD, 'while')) {
        this.compileWhile();
      } else if (this.peekIs(TokenType.KEYWORD, 'do')) {
        this.compileDo();
      } else if (this.peekIs(TokenType.KEYWORD, 'return')) {
        this.compileReturn();
      } else {
        break;
      }
    }
  }

  /**
   * letStatement: 'let' varName ('[' expression ']')? '=' expression ';'
   */
  compileLet() {
    this.eat(TokenType.KEYWORD, 'let');
    const varName = this.eat(TokenType.IDENTIFIER);
    const segment = this.symbols.segmentOf(varName);
    const index = this.symbols.indexOf(varName);
    if (!segment) {
      throw new ReferenceError(`Undeclared variable '${varName}' in ${this.className}`);
    }

    const isArray = this.peekIs(TokenType.SYMBOL, '[');
    if (isArray) {
      this.eat(TokenType.SYMBOL, '[');
      this.vm.writePush(segment, index);
      this.compileExpression();
      this.eat(TokenType.SYMBOL, ']');
      this.vm.writeArithmetic('add');
    }

    this.eat(TokenType.SYMBOL, '=');
    this.compileExpression();
    this.eat(TokenType.SYMBOL, ';');

    if (isArray) {
      this.vm.writePop('temp', 0);
      this.vm.writePop('pointer', 1);
      this.vm.writePush('temp', 0);
      this.vm.writePop('that', 0);
    } else {
      this.vm.writePop(segment, index);
    }
  }

  /**
   * ifStatement: 'if' '(' expression ')' '{' statements '}' ('else' '{' statements '}')?
   */
  compileIf() {
    const trueLabel = this.nextLabel('IF_TRUE');
    const falseLabel = this.nextLabel('IF_FALSE');
    const endLabel = this.nextLabel('IF_END');

    this.eat(TokenType.KEYWORD, 'if');
    this.eat(TokenType.SYMBOL, '(');
    this.compileExpression();
    this.eat(TokenType.SYMBOL, ')');

    this.vm.writeIf(trueLabel);
    this.vm.writeGoto(falseLabel);
    this.vm.writeLabel(trueLabel);

    this.eat(TokenType.SYMBOL, '{');
    this.compileStatements();
    this.eat(TokenType.SYMBOL, '}');

    if (this.peekIs(TokenType.KEYWORD, 'else')) {
      this.vm.writeGoto(endLabel);
      this.vm.writeLabel(falseLabel);
      this.eat(TokenType.KEYWORD, 'else');
      this.eat(TokenType.SYMBOL, '{');
      this.compileStatements();
      this.eat(TokenType.SYMBOL, '}');
      this.vm.writeLabel(endLabel);
    } else {
      this.vm.writeLabel(falseLabel);
    }
  }

  /**
   * whileStatement: 'while' '(' expression ')' '{' statements '}'
   */
  compileWhile() {
    const expLabel = this.nextLabel('WHILE_EXP');
    const endLabel = this.nextLabel('WHILE_END');

    this.vm.writeLabel(expLabel);
    this.eat(TokenType.KEYWORD, 'while');
    this.eat(TokenType.SYMBOL, '(');
    this.compileExpression();
    this.eat(TokenType.SYMBOL, ')');

    this.vm.writeArithmetic('not');
    this.vm.writeIf(endLabel);

    this.eat(TokenType.SYMBOL, '{');
    this.compileStatements();
    this.eat(TokenType.SYMBOL, '}');

    this.vm.writeGoto(expLabel);
    this.vm.writeLabel(endLabel);
  }

  /**
   * doStatement: 'do' subroutineCall ';'
   */
  compileDo() {
    this.eat(TokenType.KEYWORD, 'do');
    const firstIdent = this.eat(TokenType.IDENTIFIER);
    this.compileSubroutineCall(firstIdent);
    this.eat(TokenType.SYMBOL, ';');
    this.vm.writePop('temp', 0);
  }

  /**
   * returnStatement: 'return' expression? ';'
   */
  compileReturn() {
    this.eat(TokenType.KEYWORD, 'return');
    if (!this.peekIs(TokenType.SYMBOL, ';')) {
      this.compileExpression();
    } else {
      this.vm.writePush('constant', 0);
    }
    this.eat(TokenType.SYMBOL, ';');
    this.vm.writeReturn();
  }

  /**
   * expression: term (op term)*
   */
  compileExpression() {
    this.compileTerm();

    while (true) {
      const next = this.tokenizer.peek();
      if (!next || next.type !== TokenType.SYMBOL || !BINARY_OP_COMMANDS[next.value]) {
        break;
      }
      const op = this.eat(TokenType.SYMBOL);
      this.compileTerm();
      const action = BINARY_OP_COMMANDS[op];
      if (action.type === 'arith') {
        this.vm.writeArithmetic(action.cmd);
      } else {
        this.vm.writeCall(action.name, action.nArgs);
      }
    }
  }

  /**
   * term: integerConstant | stringConstant | keywordConstant |
   *       varName | varName '[' expression ']' | subroutineCall |
   *       '(' expression ')' | unaryOp term
   */
  compileTerm() {
    const next = this.tokenizer.peek();
    if (!next) {
      throw new SyntaxError('Unexpected end of input in term');
    }

    if (next.type === TokenType.INT_CONST) {
      const val = this.eat(TokenType.INT_CONST);
      this.vm.writePush('constant', val);
      return;
    }

    if (next.type === TokenType.STRING_CONST) {
      const str = this.eat(TokenType.STRING_CONST);
      this.vm.writePush('constant', str.length);
      this.vm.writeCall('String.new', 1);
      for (let i = 0; i < str.length; i++) {
        this.vm.writePush('constant', str.charCodeAt(i));
        this.vm.writeCall('String.appendChar', 2);
      }
      return;
    }

    if (next.type === TokenType.KEYWORD) {
      const kw = this.eat(TokenType.KEYWORD);
      if (kw === 'true') {
        this.vm.writePush('constant', 0);
        this.vm.writeArithmetic('not');
      } else if (kw === 'false' || kw === 'null') {
        this.vm.writePush('constant', 0);
      } else if (kw === 'this') {
        this.vm.writePush('pointer', 0);
      } else {
        throw new SyntaxError(`Unexpected keyword '${kw}' in term`);
      }
      return;
    }

    if (next.type === TokenType.SYMBOL && next.value === '(') {
      this.eat(TokenType.SYMBOL, '(');
      this.compileExpression();
      this.eat(TokenType.SYMBOL, ')');
      return;
    }

    if (next.type === TokenType.SYMBOL && UNARY_OP_COMMANDS[next.value]) {
      const op = this.eat(TokenType.SYMBOL);
      this.compileTerm();
      this.vm.writeArithmetic(UNARY_OP_COMMANDS[op]);
      return;
    }

    if (next.type === TokenType.IDENTIFIER) {
      const ident = this.eat(TokenType.IDENTIFIER);
      if (this.peekIs(TokenType.SYMBOL, '[')) {
        const segment = this.symbols.segmentOf(ident);
        const index = this.symbols.indexOf(ident);
        if (!segment) {
          throw new ReferenceError(`Undeclared array '${ident}' in ${this.className}`);
        }
        this.eat(TokenType.SYMBOL, '[');
        this.vm.writePush(segment, index);
        this.compileExpression();
        this.eat(TokenType.SYMBOL, ']');
        this.vm.writeArithmetic('add');
        this.vm.writePop('pointer', 1);
        this.vm.writePush('that', 0);
      } else if (this.peekIs(TokenType.SYMBOL, '(') || this.peekIs(TokenType.SYMBOL, '.')) {
        this.compileSubroutineCall(ident);
      } else {
        const segment = this.symbols.segmentOf(ident);
        const index = this.symbols.indexOf(ident);
        if (!segment) {
          throw new ReferenceError(`Undeclared variable '${ident}' in ${this.className}`);
        }
        this.vm.writePush(segment, index);
      }
      return;
    }

    throw new SyntaxError(`Unexpected token in term: ${next.type} (${next.value})`);
  }

  /**
   * subroutineCall: subroutineName '(' expressionList ')' |
   *                 (className | varName) '.' subroutineName '(' expressionList ')'
   * @param {string} firstIdent - Already consumed leading identifier.
   */
  compileSubroutineCall(firstIdent) {
    let fullName;
    let nArgs = 0;

    if (this.peekIs(TokenType.SYMBOL, '.')) {
      this.eat(TokenType.SYMBOL, '.');
      const subName = this.eat(TokenType.IDENTIFIER);
      const entry = this.symbols.lookup(firstIdent);
      if (entry) {
        this.vm.writePush(this.symbols.segmentOf(firstIdent), entry.index);
        fullName = `${entry.type}.${subName}`;
        nArgs = 1;
      } else {
        fullName = `${firstIdent}.${subName}`;
      }
    } else {
      this.vm.writePush('pointer', 0);
      fullName = `${this.className}.${firstIdent}`;
      nArgs = 1;
    }

    this.eat(TokenType.SYMBOL, '(');
    nArgs += this.compileExpressionList();
    this.eat(TokenType.SYMBOL, ')');
    this.vm.writeCall(fullName, nArgs);
  }

  /**
   * expressionList: (expression (',' expression)*)?
   * @returns {number} Number of expressions compiled.
   */
  compileExpressionList() {
    if (this.peekIs(TokenType.SYMBOL, ')')) {
      return 0;
    }

    let count = 1;
    this.compileExpression();

    while (this.peekIs(TokenType.SYMBOL, ',')) {
      this.eat(TokenType.SYMBOL, ',');
      this.compileExpression();
      count++;
    }

    return count;
  }
}

module.exports = { CompilationEngine };
