/**
 * VMWriter.js - Emits Hack VM commands for the Nand2Tetris Jack compiler.
 * 使用 Gemini 輔助製作
 */

'use strict';

class VMWriter {
  constructor() {
    this.lines = [];
  }

  writePush(segment, index) {
    this.lines.push(`push ${segment} ${index}`);
  }

  writePop(segment, index) {
    this.lines.push(`pop ${segment} ${index}`);
  }

  writeArithmetic(command) {
    this.lines.push(command);
  }

  writeLabel(label) {
    this.lines.push(`label ${label}`);
  }

  writeGoto(label) {
    this.lines.push(`goto ${label}`);
  }

  writeIf(label) {
    this.lines.push(`if-goto ${label}`);
  }

  writeCall(name, nArgs) {
    this.lines.push(`call ${name} ${nArgs}`);
  }

  writeFunction(name, nLocals) {
    this.lines.push(`function ${name} ${nLocals}`);
  }

  writeReturn() {
    this.lines.push('return');
  }

  getOutput() {
    return this.lines.join('\n') + '\n';
  }
}

module.exports = { VMWriter };
