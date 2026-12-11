import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseVM } from './src/vmparse.js';
import { CodeWriter } from './src/codewriter.js';

/**
 * Translate one or more VM sources into Hack assembly.
 * @param {Array<{ fileName: string, source: string }>} files
 * @param {{ bootstrap?: boolean }} [options]
 * @returns {string}
 */
export function translateSources(files, options = {}) {
  const writer = new CodeWriter();
  if (options.bootstrap) {
    writer.writeInit();
  }
  for (const { fileName, source } of files) {
    writer.setFileName(fileName);
    const commands = parseVM(source);
    for (const cmd of commands) {
      writer.writeCommand(cmd);
    }
  }
  return writer.toString();
}

/**
 * Translate a .vm file or a directory of .vm files and write the output .asm file.
 * @param {string} inputPath
 * @param {{ outputPath?: string, bootstrap?: boolean }} [options]
 * @returns {{ outputPath: string, inputFiles: string[], asm: string }}
 */
export function translatePath(inputPath, options = {}) {
  const resolved = path.resolve(inputPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Input path does not exist: ${resolved}`);
  }

  const stat = fs.statSync(resolved);
  let vmFiles = [];
  let defaultOutput;
  let defaultBootstrap;

  if (stat.isDirectory()) {
    const entries = fs.readdirSync(resolved)
      .filter((name) => name.endsWith('.vm'))
      .sort((a, b) => {
        if (a === 'Sys.vm') return -1;
        if (b === 'Sys.vm') return 1;
        return a.localeCompare(b);
      });

    if (entries.length === 0) {
      throw new Error(`No .vm files found in directory: ${resolved}`);
    }

    vmFiles = entries.map((name) => path.join(resolved, name));
    const dirName = path.basename(resolved);
    defaultOutput = path.join(resolved, `${dirName}.asm`);
    defaultBootstrap = true;
  } else {
    if (!resolved.endsWith('.vm')) {
      throw new Error(`Expected a .vm file or directory, got: ${resolved}`);
    }
    vmFiles = [resolved];
    defaultOutput = resolved.replace(/\.vm$/i, '.asm');
    defaultBootstrap = false;
  }

  const bootstrap = options.bootstrap !== undefined ? options.bootstrap : defaultBootstrap;
  const outputPath = options.outputPath ? path.resolve(options.outputPath) : defaultOutput;

  const sources = vmFiles.map((filePath) => ({
    fileName: filePath,
    source: fs.readFileSync(filePath, 'utf8'),
  }));

  const asm = translateSources(sources, { bootstrap });
  fs.writeFileSync(outputPath, asm, 'utf8');

  return { outputPath, inputFiles: vmFiles, asm };
}

function parseCLIArgs(argv) {
  let input = null;
  let outputPath;
  let bootstrap;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-o' || arg === '--output') {
      outputPath = argv[++i];
      if (!outputPath) throw new Error(`Missing value after ${arg}`);
    } else if (arg === '--bootstrap') {
      bootstrap = true;
    } else if (arg === '--no-bootstrap') {
      bootstrap = false;
    } else if (arg === '-h' || arg === '--help') {
      return { help: true };
    } else if (!input) {
      input = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  return { help: false, input, outputPath, bootstrap };
}

function printUsage() {
  console.log(
    'Usage: node VMTranslator.js <file.vm | directory> [-o output.asm] [--bootstrap | --no-bootstrap]',
  );
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  try {
    const args = parseCLIArgs(process.argv.slice(2));
    if (args.help || !args.input) {
      printUsage();
      process.exit(args.help ? 0 : 1);
    }
    const result = translatePath(args.input, {
      outputPath: args.outputPath,
      bootstrap: args.bootstrap,
    });
    console.log(`Translated ${result.inputFiles.length} file(s) -> ${result.outputPath}`);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
