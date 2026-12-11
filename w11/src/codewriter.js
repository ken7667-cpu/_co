import path from 'node:path';
import { CommandType } from './vmparse.js';

const SEGMENT_POINTERS = Object.freeze({
  local: 'LCL',
  argument: 'ARG',
  this: 'THIS',
  that: 'THAT',
});

const BINARY_OP = Object.freeze({
  add: 'M=D+M',
  sub: 'M=M-D',
  and: 'M=D&M',
  or: 'M=D|M',
});

const UNARY_OP = Object.freeze({
  neg: 'M=-M',
  not: 'M=!M',
});

const CMP_JUMP = Object.freeze({
  eq: 'JEQ',
  gt: 'JGT',
  lt: 'JLT',
});

/**
 * Translates parsed Nand2Tetris VM commands into Hack Assembly (.asm).
 */
export class CodeWriter {
  constructor() {
    /** @type {string[]} */
    this.lines = [];
    this.fileName = 'Main';
    this.currentFunction = '';
    this.cmpCounter = 0;
    this.callCounter = 0;
  }

  /**
   * Emit raw assembly lines.
   * @param {...string} asmLines
   */
  emit(...asmLines) {
    this.lines.push(...asmLines);
  }

  /**
   * Set the current .vm file name (used for static variable symbols).
   * @param {string} filePath
   */
  setFileName(filePath) {
    const base = path.basename(filePath, path.extname(filePath));
    // Sanitize to valid Hack symbol characters
    this.fileName = base.replace(/[^A-Za-z0-9_.$:]/g, '_');
    this.emit(`// ========== File: ${path.basename(filePath)} ==========`);
  }

  /**
   * Emit Hack bootstrap code: SP = 256; call Sys.init 0
   */
  writeInit() {
    this.emit(
      '// Bootstrap code',
      '@256',
      'D=A',
      '@SP',
      'M=D',
    );
    this.writeCall('Sys.init', 0);
  }

  /**
   * Push the value currently in D register onto the stack.
   */
  pushD() {
    this.emit(
      '@SP',
      'A=M',
      'M=D',
      '@SP',
      'M=M+1',
    );
  }

  /**
   * Pop top of stack into D register.
   */
  popD() {
    this.emit(
      '@SP',
      'AM=M-1',
      'D=M',
    );
  }

  /**
   * Write assembly for an arithmetic or logical command.
   * @param {string} cmd
   */
  writeArithmetic(cmd) {
    this.emit(`// ${cmd}`);

    if (cmd in BINARY_OP) {
      this.emit(
        '@SP',
        'AM=M-1',
        'D=M',
        'A=A-1',
        BINARY_OP[cmd],
      );
      return;
    }

    if (cmd in UNARY_OP) {
      this.emit(
        '@SP',
        'A=M-1',
        UNARY_OP[cmd],
      );
      return;
    }

    if (cmd in CMP_JUMP) {
      const id = this.cmpCounter++;
      const trueLabel = `CMP_TRUE_${id}`;
      const endLabel = `CMP_END_${id}`;
      this.emit(
        '@SP',
        'AM=M-1',
        'D=M',
        'A=A-1',
        'D=M-D',
        `@${trueLabel}`,
        `D;${CMP_JUMP[cmd]}`,
        '@SP',
        'A=M-1',
        'M=0',
        `@${endLabel}`,
        '0;JMP',
        `(${trueLabel})`,
        '@SP',
        'A=M-1',
        'M=-1',
        `(${endLabel})`,
      );
      return;
    }

    throw new Error(`Unsupported arithmetic command: ${cmd}`);
  }

  /**
   * Write assembly for push or pop.
   * @param {string} type
   * @param {string} segment
   * @param {number} index
   */
  writePushPop(type, segment, index) {
    const isPush = type === CommandType.C_PUSH;
    this.emit(`// ${isPush ? 'push' : 'pop'} ${segment} ${index}`);

    if (segment === 'constant') {
      if (!isPush) {
        throw new Error('Cannot pop into constant segment');
      }
      this.emit(`@${index}`, 'D=A');
      this.pushD();
      return;
    }

    if (segment in SEGMENT_POINTERS) {
      const base = SEGMENT_POINTERS[segment];
      if (isPush) {
        this.emit(`@${index}`, 'D=A', `@${base}`, 'A=D+M', 'D=M');
        this.pushD();
      } else {
        this.emit(`@${index}`, 'D=A', `@${base}`, 'D=D+M', '@R13', 'M=D');
        this.popD();
        this.emit('@R13', 'A=M', 'M=D');
      }
      return;
    }

    if (segment === 'temp') {
      if (index < 0 || index > 7) {
        throw new Error(`temp segment index out of range (0..7): ${index}`);
      }
      const addr = 5 + index;
      if (isPush) {
        this.emit(`@${addr}`, 'D=M');
        this.pushD();
      } else {
        this.popD();
        this.emit(`@${addr}`, 'M=D');
      }
      return;
    }

    if (segment === 'pointer') {
      if (index !== 0 && index !== 1) {
        throw new Error(`pointer segment index must be 0 or 1, got ${index}`);
      }
      const target = index === 0 ? 'THIS' : 'THAT';
      if (isPush) {
        this.emit(`@${target}`, 'D=M');
        this.pushD();
      } else {
        this.popD();
        this.emit(`@${target}`, 'M=D');
      }
      return;
    }

    if (segment === 'static') {
      const sym = `${this.fileName}.${index}`;
      if (isPush) {
        this.emit(`@${sym}`, 'D=M');
        this.pushD();
      } else {
        this.popD();
        this.emit(`@${sym}`, 'M=D');
      }
      return;
    }

    throw new Error(`Unknown memory segment: ${segment}`);
  }

  /**
   * Build a function-scoped label name per Nand2Tetris Chapter 8 spec.
   * @param {string} label
   * @returns {string}
   */
  scopedLabel(label) {
    return this.currentFunction ? `${this.currentFunction}$${label}` : label;
  }

  /**
   * Write assembly for `label`.
   * @param {string} label
   */
  writeLabel(label) {
    this.emit(`// label ${label}`, `(${this.scopedLabel(label)})`);
  }

  /**
   * Write assembly for `goto`.
   * @param {string} label
   */
  writeGoto(label) {
    this.emit(`// goto ${label}`, `@${this.scopedLabel(label)}`, '0;JMP');
  }

  /**
   * Write assembly for `if-goto`.
   * @param {string} label
   */
  writeIf(label) {
    this.emit(`// if-goto ${label}`);
    this.popD();
    this.emit(`@${this.scopedLabel(label)}`, 'D;JNE');
  }

  /**
   * Write assembly for `function f nVars`.
   * @param {string} functionName
   * @param {number} numVars
   */
  writeFunction(functionName, numVars) {
    this.currentFunction = functionName;
    this.emit(`// function ${functionName} ${numVars}`, `(${functionName})`);
    for (let i = 0; i < numVars; i++) {
      this.emit('@0', 'D=A');
      this.pushD();
    }
  }

  /**
   * Write assembly for `call f nArgs`.
   * @param {string} functionName
   * @param {number} numArgs
   */
  writeCall(functionName, numArgs) {
    const retLabel = `${this.currentFunction || 'BOOTSTRAP'}$ret.${this.callCounter++}`;
    this.emit(`// call ${functionName} ${numArgs}`);

    // push return address
    this.emit(`@${retLabel}`, 'D=A');
    this.pushD();

    // push LCL, ARG, THIS, THAT
    for (const seg of ['LCL', 'ARG', 'THIS', 'THAT']) {
      this.emit(`@${seg}`, 'D=M');
      this.pushD();
    }

    // ARG = SP - 5 - nArgs
    this.emit(
      '@SP',
      'D=M',
      `@${5 + numArgs}`,
      'D=D-A',
      '@ARG',
      'M=D',
    );

    // LCL = SP
    this.emit(
      '@SP',
      'D=M',
      '@LCL',
      'M=D',
    );

    // goto functionName
    this.emit(`@${functionName}`, '0;JMP');

    // (retLabel)
    this.emit(`(${retLabel})`);
  }

  /**
   * Write assembly for `return`.
   */
  writeReturn() {
    this.emit('// return');

    // R13 = FRAME = LCL
    this.emit('@LCL', 'D=M', '@R13', 'M=D');

    // R14 = RET = *(FRAME - 5) (must be saved before *ARG = pop() in case nArgs == 0)
    this.emit('@5', 'A=D-A', 'D=M', '@R14', 'M=D');

    // *ARG = pop()
    this.popD();
    this.emit('@ARG', 'A=M', 'M=D');

    // SP = ARG + 1
    this.emit('@ARG', 'D=M+1', '@SP', 'M=D');

    // Restore THAT, THIS, ARG, LCL from FRAME - 1..4
    const restoreTargets = ['THAT', 'THIS', 'ARG', 'LCL'];
    for (let i = 0; i < restoreTargets.length; i++) {
      this.emit(
        '@R13',
        'D=M',
        `@${i + 1}`,
        'A=D-A',
        'D=M',
        `@${restoreTargets[i]}`,
        'M=D',
      );
    }

    // goto RET
    this.emit('@R14', 'A=M', '0;JMP');
  }

  /**
   * Translate a parsed command object.
   * @param {ReturnType<import('./vmparse.js').parseLine>} cmd
   */
  writeCommand(cmd) {
    switch (cmd.type) {
      case CommandType.C_ARITHMETIC:
        this.writeArithmetic(cmd.cmd);
        break;
      case CommandType.C_PUSH:
      case CommandType.C_POP:
        this.writePushPop(cmd.type, cmd.arg1, cmd.arg2);
        break;
      case CommandType.C_LABEL:
        this.writeLabel(cmd.arg1);
        break;
      case CommandType.C_GOTO:
        this.writeGoto(cmd.arg1);
        break;
      case CommandType.C_IF:
        this.writeIf(cmd.arg1);
        break;
      case CommandType.C_FUNCTION:
        this.writeFunction(cmd.arg1, cmd.arg2);
        break;
      case CommandType.C_CALL:
        this.writeCall(cmd.arg1, cmd.arg2);
        break;
      case CommandType.C_RETURN:
        this.writeReturn();
        break;
      default:
        throw new Error(`Unhandled command type: ${cmd.type}`);
    }
  }

  /**
   * Return the generated Hack assembly as a string.
   * @returns {string}
   */
  toString() {
    return this.lines.join('\n') + '\n';
  }
}
