/**
 * Minimal, accurate 16-bit Hack Assembler & CPU Emulator for verifying VMTranslator output.
 */

const PREDEFINED_SYMBOLS = {
  SP: 0, LCL: 1, ARG: 2, THIS: 3, THAT: 4,
  R0: 0, R1: 1, R2: 2, R3: 3, R4: 4, R5: 5, R6: 6, R7: 7,
  R8: 8, R9: 9, R10: 10, R11: 11, R12: 12, R13: 13, R14: 14, R15: 15,
  SCREEN: 16384, KBD: 24576,
};

function toSigned16(v) {
  const u = v & 0xffff;
  return u >= 0x8000 ? u - 0x10000 : u;
}

/**
 * Assemble Hack .asm text into an array of decoded instructions.
 * @param {string} asmSource
 */
export function assemble(asmSource) {
  const symbols = { ...PREDEFINED_SYMBOLS };
  const rawLines = asmSource.split(/\r?\n/);
  const instructions = [];

  // Pass 1: collect (LABEL)
  let romAddr = 0;
  for (const raw of rawLines) {
    const idx = raw.indexOf('//');
    const line = (idx >= 0 ? raw.slice(0, idx) : raw).trim();
    if (!line) continue;
    if (line.startsWith('(') && line.endsWith(')')) {
      const label = line.slice(1, -1);
      symbols[label] = romAddr;
    } else {
      instructions.push(line);
      romAddr++;
    }
  }

  // Pass 2: resolve A-instructions and parse C-instructions
  let nextVar = 16;
  return instructions.map((line) => {
    if (line.startsWith('@')) {
      const sym = line.slice(1);
      let val;
      if (/^\d+$/.test(sym)) {
        val = Number(sym);
      } else {
        if (!(sym in symbols)) {
          symbols[sym] = nextVar++;
        }
        val = symbols[sym];
      }
      return { kind: 'A', value: val & 0x7fff };
    }

    let dest = '';
    let rest = line;
    const eqIdx = rest.indexOf('=');
    if (eqIdx >= 0) {
      dest = rest.slice(0, eqIdx).trim();
      rest = rest.slice(eqIdx + 1).trim();
    }

    let comp = rest;
    let jump = '';
    const semiIdx = rest.indexOf(';');
    if (semiIdx >= 0) {
      comp = rest.slice(0, semiIdx).trim();
      jump = rest.slice(semiIdx + 1).trim();
    }

    return { kind: 'C', dest, comp, jump, raw: line };
  });
}

function evalComp(comp, A, D, M) {
  switch (comp) {
    case '0': return 0;
    case '1': return 1;
    case '-1': return -1;
    case 'D': return D;
    case 'A': return A;
    case 'M': return M;
    case '!D': return toSigned16(~D);
    case '!A': return toSigned16(~A);
    case '!M': return toSigned16(~M);
    case '-D': return toSigned16(-D);
    case '-A': return toSigned16(-A);
    case '-M': return toSigned16(-M);
    case 'D+1': return toSigned16(D + 1);
    case 'A+1': return toSigned16(A + 1);
    case 'M+1': return toSigned16(M + 1);
    case 'D-1': return toSigned16(D - 1);
    case 'A-1': return toSigned16(A - 1);
    case 'M-1': return toSigned16(M - 1);
    case 'D+A': return toSigned16(D + A);
    case 'D+M': return toSigned16(D + M);
    case 'D-A': return toSigned16(D - A);
    case 'D-M': return toSigned16(D - M);
    case 'A-D': return toSigned16(A - D);
    case 'M-D': return toSigned16(M - D);
    case 'D&A': return toSigned16(D & A);
    case 'D&M': return toSigned16(D & M);
    case 'D|A': return toSigned16(D | A);
    case 'D|M': return toSigned16(D | M);
    default: throw new Error(`Unknown comp expression: ${comp}`);
  }
}

function shouldJump(jump, val) {
  switch (jump) {
    case '': return false;
    case 'JGT': return val > 0;
    case 'JEQ': return val === 0;
    case 'JGE': return val >= 0;
    case 'JLT': return val < 0;
    case 'JNE': return val !== 0;
    case 'JLE': return val <= 0;
    case 'JMP': return true;
    default: throw new Error(`Unknown jump condition: ${jump}`);
  }
}

/**
 * Run assembled Hack program with initial RAM state.
 * @param {string} asmSource
 * @param {Record<number, number>} [initialRam]
 * @param {number} [maxCycles]
 * @returns {{ ram: Int16Array, A: number, D: number, PC: number, cycles: number }}
 */
export function runHack(asmSource, initialRam = {}, maxCycles = 200000) {
  const rom = assemble(asmSource);
  const ram = new Int16Array(32768);
  for (const [addr, val] of Object.entries(initialRam)) {
    ram[Number(addr)] = toSigned16(val);
  }

  let A = 0;
  let D = 0;
  let PC = 0;
  let cycles = 0;

  while (PC >= 0 && PC < rom.length && cycles < maxCycles) {
    const inst = rom[PC];
    cycles++;

    if (inst.kind === 'A') {
      A = inst.value;
      PC++;
      continue;
    }

    const M = A >= 0 && A < ram.length ? ram[A] : 0;
    const out = evalComp(inst.comp, A, D, M);
    const oldA = A;

    if (inst.dest.includes('M') && oldA >= 0 && oldA < ram.length) {
      ram[oldA] = out;
    }
    if (inst.dest.includes('D')) {
      D = out;
    }
    if (inst.dest.includes('A')) {
      A = out;
    }

    if (shouldJump(inst.jump, out)) {
      if (oldA === PC) {
        // Infinite self-loop reached (e.g. (END) @END 0;JMP)
        break;
      }
      PC = oldA;
    } else {
      PC++;
    }
  }

  return { ram, A, D, PC, cycles };
}
