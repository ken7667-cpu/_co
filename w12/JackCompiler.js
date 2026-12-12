#!/usr/bin/env node
/**
 * JackCompiler.js - CLI entry point for the Nand2Tetris Project 11 Jack Compiler.
 * Usage:
 *   node JackCompiler.js <input.jack | input_dir> [--out <output_dir>]
 *
 * 使用 Gemini 輔助製作
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { JackTokenizer } = require('./JackTokenizer');
const { VMWriter } = require('./VMWriter');
const { CompilationEngine } = require('./CompilationEngine');

function compileFile(jackPath, outDir = null) {
  const source = fs.readFileSync(jackPath, 'utf8');
  const tokenizer = new JackTokenizer(source);
  const vmWriter = new VMWriter();
  const engine = new CompilationEngine(tokenizer, vmWriter);
  engine.compileClass();

  const targetDir = outDir || path.dirname(jackPath);
  fs.mkdirSync(targetDir, { recursive: true });
  const baseName = path.basename(jackPath, '.jack');
  const vmPath = path.join(targetDir, `${baseName}.vm`);
  fs.writeFileSync(vmPath, vmWriter.getOutput(), 'utf8');
  return vmPath;
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('Usage: node JackCompiler.js <file.jack | directory> [--out <outputDir>]');
    process.exit(1);
  }

  let inputPath = null;
  let outDir = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && i + 1 < args.length) {
      outDir = path.resolve(args[++i]);
    } else if (!inputPath) {
      inputPath = path.resolve(args[i]);
    }
  }

  if (!inputPath || !fs.existsSync(inputPath)) {
    console.error(`Error: Input path not found: ${inputPath}`);
    process.exit(1);
  }

  const stat = fs.statSync(inputPath);
  const jackFiles = [];

  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(inputPath)) {
      if (entry.endsWith('.jack')) {
        jackFiles.push(path.join(inputPath, entry));
      }
    }
    if (jackFiles.length === 0) {
      console.error(`Error: No .jack files found in directory: ${inputPath}`);
      process.exit(1);
    }
  } else if (inputPath.endsWith('.jack')) {
    jackFiles.push(inputPath);
  } else {
    console.error('Error: Input must be a .jack file or a directory containing .jack files.');
    process.exit(1);
  }

  for (const file of jackFiles) {
    const outPath = compileFile(file, outDir);
    console.log(`Compiled: ${path.basename(file)} -> ${outPath}`);
  }
}

main();
