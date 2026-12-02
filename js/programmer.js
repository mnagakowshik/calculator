/**
 * Programmer calculator engine using BigInt for exact 8/16/32/64-bit arithmetic.
 */
(function (root) {
  const WORD_BITS = { QWORD: 64, DWORD: 32, WORD: 16, BYTE: 8 };
  const RADIX_MAP = { HEX: 16, DEC: 10, OCT: 8, BIN: 2 };

  function maskSigned(value, wordSize = 'QWORD') {
    return BigInt.asIntN(WORD_BITS[wordSize] || 64, value);
  }

  function maskUnsigned(value, wordSize = 'QWORD') {
    return BigInt.asUintN(WORD_BITS[wordSize] || 64, value);
  }

  function formatAllBases(value, wordSize = 'QWORD') {
    const signed = maskSigned(value, wordSize);
    const unsigned = maskUnsigned(value, wordSize);

    const hexRaw = unsigned.toString(16).toUpperCase();
    const octRaw = unsigned.toString(8);
    const binRaw = unsigned.toString(2);

    const hex = hexRaw.replace(/\B(?=(\w{4})+(?!\w))/g, ' ');
    const binPadded = binRaw.padStart(Math.ceil(binRaw.length / 4) * 4, '0');
    const bin = binPadded.replace(/\B(?=(\d{4})+(?!\d))/g, ' ');

    return {
      DEC: signed.toString(10),
      HEX: hex,
      OCT: octRaw,
      BIN: bin,
      signedValue: signed,
      unsignedValue: unsigned,
    };
  }

  function parseInBase(str, base = 'DEC', wordSize = 'QWORD') {
    const clean = str.replace(/\s+/g, '');
    if (!clean || clean === '-') return 0n;
    const radix = RADIX_MAP[base] || 10;
    let val;
    if (radix === 16) val = BigInt('0x' + clean.replace(/^-/, ''));
    else if (radix === 8) val = BigInt('0o' + clean.replace(/^-/, ''));
    else if (radix === 2) val = BigInt('0b' + clean.replace(/^-/, ''));
    else val = BigInt(clean);

    if (clean.startsWith('-') && radix !== 10) val = -val;
    return maskSigned(val, wordSize);
  }

  function applyProgrammerOp(a, b, op, wordSize = 'QWORD') {
    const bits = WORD_BITS[wordSize] || 64;
    let res;
    switch (op) {
      case '+': res = a + b; break;
      case '-': res = a - b; break;
      case '*': res = a * b; break;
      case '/':
        if (b === 0n) throw new Error('Division by zero');
        res = a / b;
        break;
      case '%':
        if (b === 0n) throw new Error('Modulo by zero');
        res = a % b;
        break;
      case 'AND': res = a & b; break;
      case 'OR': res = a | b; break;
      case 'XOR': res = a ^ b; break;
      case 'NAND': res = ~(a & b); break;
      case 'NOR': res = ~(a | b); break;
      case 'LSH': {
        const shift = b < 0n ? 0n : b >= BigInt(bits) ? BigInt(bits) : b;
        res = a << shift;
        break;
      }
      case 'RSH': {
        const shift = b < 0n ? 0n : b >= BigInt(bits) ? BigInt(bits) : b;
        res = a >> shift;
        break;
      }
      default:
        res = b;
    }
    return maskSigned(res, wordSize);
  }

  function applyBitwiseNot(a, wordSize = 'QWORD') {
    return maskSigned(~a, wordSize);
  }

  function toggleBit(a, bitIndex, wordSize = 'QWORD') {
    return maskSigned(a ^ (1n << BigInt(bitIndex)), wordSize);
  }

  const api = {
    WORD_BITS,
    RADIX_MAP,
    maskSigned,
    maskUnsigned,
    formatAllBases,
    parseInBase,
    applyProgrammerOp,
    applyBitwiseNot,
    toggleBit,
  };
  root.OmniCalc = Object.assign(root.OmniCalc || {}, { Programmer: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
