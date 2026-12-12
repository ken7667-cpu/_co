/**
 * test_all.js - Test JackCompiler against Nand2Tetris Project 11 test suite.
 * Outputs to ./test_output/ without modifying original source files.
 * 使用 Gemini 輔助製作
 */

'use strict';

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const TEST_ROOT = 'C:\\Users\\ken76\\OneDrive\\桌面\\programming\\HDL\\co\\nand2tetris\\11\\jack';
const OUT_ROOT = path.join(__dirname, 'test_output');
const PROJECTS = ['Seven', 'ConvertToBin', 'Square', 'Average', 'Pong', 'ComplexArrays'];

let totalCompiled = 0;

for (const proj of PROJECTS) {
  const srcDir = path.join(TEST_ROOT, proj);
  const outDir = path.join(OUT_ROOT, proj);
  const output = execFileSync(process.execPath, [path.join(__dirname, 'JackCompiler.js'), srcDir, '--out', outDir], {
    encoding: 'utf8',
  });
  process.stdout.write(output);

  const vmFiles = fs.readdirSync(outDir).filter((f) => f.endsWith('.vm'));
  if (vmFiles.length === 0) {
    throw new Error(`No .vm files generated for ${proj}`);
  }
  totalCompiled += vmFiles.length;
}

console.log(`\nAll ${PROJECTS.length} projects (${totalCompiled} .vm files) compiled successfully into ${OUT_ROOT}`);
