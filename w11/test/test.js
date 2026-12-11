import test from 'node:test';
import assert from 'node:assert/strict';
import { translateSources } from '../VMTranslator.js';
import { runHack } from './hack_cpu.js';

test('Ch7: SimpleAdd (constant 7 + 8)', () => {
  const vm = `
    push constant 7
    push constant 8
    add
  `;
  const asm = translateSources([{ fileName: 'SimpleAdd.vm', source: vm }]);
  const { ram } = runHack(asm, { 0: 256 });
  assert.equal(ram[0], 257);
  assert.equal(ram[256], 15);
});

test('Ch7: StackTest (eq, lt, gt, add, sub, neg, and, or, not)', () => {
  const vm = `
    push constant 17
    push constant 17
    eq
    push constant 17
    push constant 16
    eq
    push constant 16
    push constant 17
    eq
    push constant 892
    push constant 891
    lt
    push constant 891
    push constant 892
    lt
    push constant 891
    push constant 891
    lt
    push constant 32767
    push constant 32766
    gt
    push constant 32766
    push constant 32767
    gt
    push constant 32766
    push constant 32766
    gt
    push constant 57
    push constant 31
    push constant 53
    add
    push constant 112
    sub
    neg
    and
    push constant 82
    or
    not
  `;
  const asm = translateSources([{ fileName: 'StackTest.vm', source: vm }]);
  const { ram } = runHack(asm, { 0: 256 });
  assert.equal(ram[0], 266);
  const expected = [-1, 0, 0, 0, -1, 0, -1, 0, 0, -91];
  for (let i = 0; i < expected.length; i++) {
    assert.equal(ram[256 + i], expected[i], `RAM[${256 + i}]`);
  }
});

test('Ch7: BasicTest (local, argument, this, that, temp)', () => {
  const vm = `
    push constant 10
    pop local 0
    push constant 21
    push constant 22
    pop argument 2
    pop argument 1
    push constant 36
    pop this 6
    push constant 42
    push constant 45
    pop that 5
    pop that 2
    push constant 510
    pop temp 6
    push local 0
    push that 5
    add
    push argument 1
    sub
    push this 6
    push this 6
    add
    sub
    push temp 6
    add
  `;
  const asm = translateSources([{ fileName: 'BasicTest.vm', source: vm }]);
  const { ram } = runHack(asm, { 0: 256, 1: 300, 2: 400, 3: 3000, 4: 3010 });
  assert.equal(ram[256], 472);
  assert.equal(ram[300], 10);
  assert.equal(ram[401], 21);
  assert.equal(ram[402], 22);
  assert.equal(ram[3006], 36);
  assert.equal(ram[3012], 42);
  assert.equal(ram[3015], 45);
  assert.equal(ram[11], 510);
});

test('Ch7: PointerTest (pointer 0/1, this, that)', () => {
  const vm = `
    push constant 3030
    pop pointer 0
    push constant 3040
    pop pointer 1
    push constant 32
    pop this 2
    push constant 46
    pop that 6
    push pointer 0
    push pointer 1
    add
    push this 2
    sub
    push that 6
    add
  `;
  const asm = translateSources([{ fileName: 'PointerTest.vm', source: vm }]);
  const { ram } = runHack(asm, { 0: 256 });
  assert.equal(ram[256], 6084);
  assert.equal(ram[3], 3030);
  assert.equal(ram[4], 3040);
  assert.equal(ram[3032], 32);
  assert.equal(ram[3046], 46);
});

test('Ch7: StaticTest (static segment)', () => {
  const vm = `
    push constant 111
    push constant 333
    push constant 888
    pop static 8
    pop static 3
    pop static 1
    push static 3
    push static 1
    sub
    push static 8
    add
  `;
  const asm = translateSources([{ fileName: 'StaticTest.vm', source: vm }]);
  const { ram } = runHack(asm, { 0: 256 });
  assert.equal(ram[256], 1110);
});

test('Ch8: BasicLoop (label, if-goto)', () => {
  const vm = `
    push constant 0
    pop local 0
    label LOOP
    push argument 0
    push local 0
    add
    pop local 0
    push argument 0
    push constant 1
    sub
    pop argument 0
    push argument 0
    if-goto LOOP
    push local 0
  `;
  const asm = translateSources([{ fileName: 'BasicLoop.vm', source: vm }]);
  const { ram } = runHack(asm, { 0: 256, 1: 300, 2: 400, 400: 3 });
  assert.equal(ram[0], 257);
  assert.equal(ram[256], 6); // 3 + 2 + 1
});

test('Ch8: FibonacciSeries (goto, if-goto, pointer)', () => {
  const vm = `
    push argument 1
    pop pointer 1
    push constant 0
    pop that 0
    push constant 1
    pop that 1
    push argument 0
    push constant 2
    sub
    pop argument 0
    label LOOP
    push argument 0
    if-goto COMPUTE_ELEMENT
    goto END
    label COMPUTE_ELEMENT
    push that 0
    push that 1
    add
    pop that 2
    push pointer 1
    push constant 1
    add
    pop pointer 1
    push argument 0
    push constant 1
    sub
    pop argument 0
    goto LOOP
    label END
  `;
  const asm = translateSources([{ fileName: 'FibonacciSeries.vm', source: vm }]);
  const { ram } = runHack(asm, { 0: 256, 1: 300, 2: 400, 400: 6, 401: 3000 });
  assert.deepEqual(
    [ram[3000], ram[3001], ram[3002], ram[3003], ram[3004], ram[3005]],
    [0, 1, 1, 2, 3, 5],
  );
});

test('Ch8: SimpleFunction (function, return)', () => {
  const vm = `
    function SimpleFunction.test 2
    push local 0
    push local 1
    add
    not
    push argument 0
    add
    push argument 1
    sub
    return
  `;
  const asm = translateSources([{ fileName: 'SimpleFunction.vm', source: vm }]);
  const { ram } = runHack(asm, {
    0: 317, 1: 317, 2: 310, 3: 3000, 4: 4000,
    310: 1234, 311: 37,
    312: 1000, 313: 305, 314: 300, 315: 3010, 316: 4010,
  });
  assert.equal(ram[0], 311);
  assert.equal(ram[1], 305);
  assert.equal(ram[2], 300);
  assert.equal(ram[3], 3010);
  assert.equal(ram[4], 4010);
  assert.equal(ram[310], 1196);
});

test('Ch8: NestedCall (Sys.init, call, return with 0 and 1 args)', () => {
  const vm = `
    function Sys.init 0
    push constant 4000
    pop pointer 0
    push constant 5000
    pop pointer 1
    call Sys.main 0
    pop temp 1
    label LOOP
    goto LOOP

    function Sys.main 5
    push constant 4001
    pop pointer 0
    push constant 5001
    pop pointer 1
    push constant 200
    pop local 1
    push constant 40
    pop local 2
    push constant 6
    pop local 3
    push constant 123
    call Sys.add12 1
    pop temp 0
    push local 0
    push local 1
    push local 2
    push local 3
    push local 4
    add
    add
    add
    add
    return

    function Sys.add12 0
    push constant 4002
    pop pointer 0
    push constant 5002
    pop pointer 1
    push argument 0
    push constant 12
    add
    return
  `;
  const asm = translateSources([{ fileName: 'Sys.vm', source: vm }], { bootstrap: true });
  const { ram } = runHack(asm, {}, 20000);
  assert.equal(ram[0], 261);
  assert.equal(ram[1], 261);
  assert.equal(ram[2], 256);
  assert.equal(ram[3], 4000);
  assert.equal(ram[4], 5000);
  assert.equal(ram[5], 135);
  assert.equal(ram[6], 246);
});

test('Ch8: FibonacciElement (multi-file recursion + bootstrap)', () => {
  const mainVm = `
    function Main.fibonacci 0
    push argument 0
    push constant 2
    lt
    if-goto N_LT_2
    goto N_GE_2
    label N_LT_2
    push argument 0
    return
    label N_GE_2
    push argument 0
    push constant 2
    sub
    call Main.fibonacci 1
    push argument 0
    push constant 1
    sub
    call Main.fibonacci 1
    add
    return
  `;
  const sysVm = `
    function Sys.init 0
    push constant 4
    call Main.fibonacci 1
    label END
    goto END
  `;
  const asm = translateSources(
    [
      { fileName: 'Sys.vm', source: sysVm },
      { fileName: 'Main.vm', source: mainVm },
    ],
    { bootstrap: true },
  );
  const { ram } = runHack(asm, {}, 20000);
  assert.equal(ram[0], 262);
  assert.equal(ram[261], 3); // fib(4) = 3
});

test('Ch8: StaticsTest (multi-file static isolation + bootstrap)', () => {
  const class1Vm = `
    function Class1.set 0
    push argument 0
    pop static 0
    push argument 1
    pop static 1
    push constant 0
    return

    function Class1.get 0
    push static 0
    push static 1
    sub
    return
  `;
  const class2Vm = `
    function Class2.set 0
    push argument 0
    pop static 0
    push argument 1
    pop static 1
    push constant 0
    return

    function Class2.get 0
    push static 0
    push static 1
    sub
    return
  `;
  const sysVm = `
    function Sys.init 0
    push constant 6
    push constant 8
    call Class1.set 2
    pop temp 0
    push constant 23
    push constant 15
    call Class2.set 2
    pop temp 0
    call Class1.get 0
    call Class2.get 0
    label END
    goto END
  `;
  const asm = translateSources(
    [
      { fileName: 'Sys.vm', source: sysVm },
      { fileName: 'Class1.vm', source: class1Vm },
      { fileName: 'Class2.vm', source: class2Vm },
    ],
    { bootstrap: true },
  );
  const { ram } = runHack(asm, {}, 20000);
  assert.equal(ram[0], 263);
  assert.equal(ram[261], -2); // 6 - 8
  assert.equal(ram[262], 8);  // 23 - 15
});
