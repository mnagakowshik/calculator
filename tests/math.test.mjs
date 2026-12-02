import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { evaluate, cleanNumber, factorial, nCr, nPr } = require('../js/math-engine.js');
const { formatAllBases, applyProgrammerOp, applyBitwiseNot, toggleBit } = require('../js/programmer.js');
const { addMatrices, mulMatrices, determinant, inverseMatrix, solveLinearSystem, solveQuadratic } = require('../js/matrix.js');
const { convertUnit } = require('../js/converter.js');

test('Standard & Scientific arithmetic and precedence', () => {
  assert.equal(cleanNumber(evaluate('2 + 3 * 4')), 14);
  assert.equal(cleanNumber(evaluate('(2 + 3) * 4')), 20);
  assert.equal(cleanNumber(evaluate('2^3^2')), 512); // right-associative
  assert.equal(cleanNumber(evaluate('0.1 + 0.2')), 0.3);
  assert.equal(cleanNumber(evaluate('2π')), cleanNumber(2 * Math.PI));
  assert.equal(cleanNumber(evaluate('3(4 + 5)')), 27);
  assert.equal(cleanNumber(evaluate('10 mod 3')), 1);
});

test('Trigonometric, logarithmic, and combinatoric functions', () => {
  assert.equal(cleanNumber(evaluate('sin(30)', { angleMode: 'DEG' })), 0.5);
  assert.equal(cleanNumber(evaluate('cos(180)', { angleMode: 'DEG' })), -1);
  assert.equal(cleanNumber(evaluate('sin(π / 2)', { angleMode: 'RAD' })), 1);
  assert.equal(cleanNumber(evaluate('asin(0.5)', { angleMode: 'DEG' })), 30);
  assert.equal(cleanNumber(evaluate('log(1000)')), 3);
  assert.equal(cleanNumber(evaluate('ln(e)')), 1);
  assert.equal(cleanNumber(evaluate('5!')), 120);
  assert.equal(factorial(0), 1);
  assert.equal(nCr(5, 2), 10);
  assert.equal(nPr(5, 2), 20);
  assert.equal(cleanNumber(evaluate('root(27, 3)')), 3);
});

test('Programmer BigInt operations & base formatting', () => {
  const bases = formatAllBases(255n, 'BYTE');
  assert.equal(bases.HEX, 'FF');
  assert.equal(bases.DEC, '-1'); // 255 in signed 8-bit is -1
  assert.equal(bases.BIN, '1111 1111');

  assert.equal(applyProgrammerOp(0b1010n, 0b1100n, 'AND', 'BYTE'), 0b1000n);
  assert.equal(applyProgrammerOp(0b1010n, 0b1100n, 'XOR', 'BYTE'), 0b0110n);
  assert.equal(applyBitwiseNot(0n, 'BYTE'), -1n);
  assert.equal(toggleBit(0n, 3, 'BYTE'), 8n);
});

test('Matrix operations & equation solvers', () => {
  const A = [
    [1, 2],
    [3, 4],
  ];
  const B = [
    [5, 6],
    [7, 8],
  ];
  assert.deepEqual(addMatrices(A, B), [
    [6, 8],
    [10, 12],
  ]);
  assert.deepEqual(mulMatrices(A, B), [
    [19, 22],
    [43, 50],
  ]);
  assert.equal(determinant(A), -2);
  assert.deepEqual(inverseMatrix(A), [
    [-2, 1],
    [1.5, -0.5],
  ]);

  const sol = solveLinearSystem(
    [
      [2, 1],
      [1, -1],
    ],
    [5, 1]
  );
  assert.deepEqual(sol, [2, 1]);

  const qReal = solveQuadratic(1, -3, 2);
  assert.deepEqual(qReal.roots, ['x₁ = 2', 'x₂ = 1']);

  const qComplex = solveQuadratic(1, 0, 1);
  assert.equal(qComplex.type, 'Complex conjugate roots');
});

test('Unit Converter accuracy', () => {
  assert.equal(convertUnit(1, 'Length', 'km', 'm'), 1000);
  assert.equal(convertUnit(100, 'Temperature', 'C', 'F'), 212);
  assert.equal(convertUnit(0, 'Temperature', 'C', 'K'), 273.15);
  assert.equal(convertUnit(1, 'Data', 'KB', 'B'), 1024);
});
