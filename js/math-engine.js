/**
 * Recursive-descent mathematical expression parser & evaluator.
 * Works directly via <script> (file://) as well as Node.js tests.
 */
(function (root) {
  const CONSTANTS = {
    pi: Math.PI,
    'π': Math.PI,
    e: Math.E,
    phi: (1 + Math.sqrt(5)) / 2,
    'φ': (1 + Math.sqrt(5)) / 2,
    tau: Math.PI * 2,
    'τ': Math.PI * 2,
  };

  function toRadians(val, angleMode) {
    if (angleMode === 'DEG') return (val * Math.PI) / 180;
    if (angleMode === 'GRAD') return (val * Math.PI) / 200;
    return val;
  }

  function fromRadians(rad, angleMode) {
    if (angleMode === 'DEG') return (rad * 180) / Math.PI;
    if (angleMode === 'GRAD') return (rad * 200) / Math.PI;
    return rad;
  }

  function factorial(n) {
    if (!Number.isFinite(n)) throw new Error('Invalid factorial input');
    if (n < 0) throw new Error('Factorial of negative number is undefined');
    if (!Number.isInteger(n)) return gamma(n + 1);
    if (n > 170) return Infinity;
    let res = 1;
    for (let i = 2; i <= n; i++) res *= i;
    return res;
  }

  function gamma(z) {
    const g = 7;
    const p = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
    z -= 1;
    let x = p[0];
    for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
    const t = z + g + 0.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
  }

  function nCr(n, r) {
    if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
      throw new Error('Invalid nCr arguments');
    }
    r = Math.min(r, n - r);
    let res = 1;
    for (let i = 1; i <= r; i++) res = (res * (n - r + i)) / i;
    return Math.round(res);
  }

  function nPr(n, r) {
    if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
      throw new Error('Invalid nPr arguments');
    }
    let res = 1;
    for (let i = 0; i < r; i++) res *= n - i;
    return res;
  }

  function gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    while (b !== 0) {
      [a, b] = [b, a % b];
    }
    return a;
  }

  function lcm(a, b) {
    if (a === 0 || b === 0) return 0;
    return Math.abs(Math.round(a) * Math.round(b)) / gcd(a, b);
  }

  function cleanNumber(val) {
    if (!Number.isFinite(val)) return val;
    if (Math.abs(val) < 1e-14) return 0;
    return Number(val.toPrecision(14));
  }

  function formatResult(val) {
    if (typeof val === 'string') return val;
    if (Number.isNaN(val)) return 'Error';
    if (val === Infinity) return '∞';
    if (val === -Infinity) return '-∞';
    const cleaned = cleanNumber(val);
    if (cleaned === 0) return '0';
    const abs = Math.abs(cleaned);
    if (abs >= 1e12 || (abs > 0 && abs < 1e-7)) {
      return cleaned.toExponential(8).replace(/\.?0+e/, 'e');
    }
    return String(cleaned);
  }

  function tokenize(expr) {
    const tokens = [];
    let i = 0;
    const src = expr
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/√/g, 'sqrt')
      .replace(/³√/g, 'cbrt');

    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      if (/[0-9.]/.test(ch)) {
        let numStr = '';
        let hasDot = false;
        while (i < src.length && (/[0-9]/.test(src[i]) || (src[i] === '.' && !hasDot))) {
          if (src[i] === '.') hasDot = true;
          numStr += src[i++];
        }
        if (i < src.length && (src[i] === 'e' || src[i] === 'E')) {
          const next = src[i + 1];
          const next2 = src[i + 2];
          if (/[0-9]/.test(next) || ((next === '+' || next === '-') && /[0-9]/.test(next2))) {
            numStr += src[i++];
            if (src[i] === '+' || src[i] === '-') numStr += src[i++];
            while (i < src.length && /[0-9]/.test(src[i])) numStr += src[i++];
          }
        }
        const val = Number(numStr);
        if (Number.isNaN(val)) throw new Error(`Invalid number: ${numStr}`);
        tokens.push({ type: 'number', value: val });
        continue;
      }

      if (/[a-zA-Zπφτ_]/.test(ch)) {
        let id = '';
        while (i < src.length && /[a-zA-Z0-9πφτ_]/.test(src[i])) id += src[i++];
        if (id.toLowerCase() === 'mod') tokens.push({ type: 'op', value: '%' });
        else tokens.push({ type: 'ident', value: id });
        continue;
      }

      if ('+-*/%^!(),'.includes(ch)) {
        if (ch === '(') tokens.push({ type: 'lparen', value: '(' });
        else if (ch === ')') tokens.push({ type: 'rparen', value: ')' });
        else if (ch === ',') tokens.push({ type: 'comma', value: ',' });
        else if (ch === '!') tokens.push({ type: 'postfix', value: '!' });
        else tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }

      throw new Error(`Unexpected character: ${ch}`);
    }
    return tokens;
  }

  function evaluate(expr, options = {}) {
    const { angleMode = 'DEG', ans = 0, vars = {} } = options;
    if (!expr || !expr.trim()) return 0;

    const tokens = tokenize(expr);
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function isImplicitMulNext(tok) {
      if (!tok) return false;
      return tok.type === 'number' || tok.type === 'ident' || tok.type === 'lparen';
    }

    function parseExpression() {
      let left = parseTerm();
      while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parseUnary();
      while (true) {
        const tok = peek();
        if (tok?.type === 'op' && (tok.value === '*' || tok.value === '/' || tok.value === '%')) {
          const op = consume().value;
          const right = parseUnary();
          if (op === '*') left *= right;
          else if (op === '/') {
            if (right === 0) throw new Error('Division by zero');
            left /= right;
          } else {
            if (right === 0) throw new Error('Modulo by zero');
            left %= right;
          }
        } else if (isImplicitMulNext(tok)) {
          left *= parseUnary();
        } else {
          break;
        }
      }
      return left;
    }

    function parseUnary() {
      const tok = peek();
      if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const val = parseUnary();
        return tok.value === '-' ? -val : val;
      }
      return parsePower();
    }

    function parsePower() {
      const base = parsePostfix();
      if (peek()?.type === 'op' && peek().value === '^') {
        consume();
        return Math.pow(base, parseUnary());
      }
      return base;
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek()?.type === 'postfix' && peek().value === '!') {
        consume();
        val = factorial(val);
      }
      return val;
    }

    function callFunction(name, args) {
      const fn = name.toLowerCase();
      const a = args[0];
      const b = args[1];

      switch (fn) {
        case 'sin': return Math.sin(toRadians(a, angleMode));
        case 'cos': return Math.cos(toRadians(a, angleMode));
        case 'tan': {
          const rad = toRadians(a, angleMode);
          if (Math.abs(Math.cos(rad)) < 1e-15) throw new Error('Tangent undefined');
          return Math.tan(rad);
        }
        case 'csc': {
          const s = Math.sin(toRadians(a, angleMode));
          if (Math.abs(s) < 1e-15) throw new Error('Cosecant undefined');
          return 1 / s;
        }
        case 'sec': {
          const c = Math.cos(toRadians(a, angleMode));
          if (Math.abs(c) < 1e-15) throw new Error('Secant undefined');
          return 1 / c;
        }
        case 'cot': {
          const rad = toRadians(a, angleMode);
          const s = Math.sin(rad);
          if (Math.abs(s) < 1e-15) throw new Error('Cotangent undefined');
          return Math.cos(rad) / s;
        }
        case 'asin':
        case 'arcsin':
          if (a < -1 || a > 1) throw new Error('Domain error: asin');
          return fromRadians(Math.asin(a), angleMode);
        case 'acos':
        case 'arccos':
          if (a < -1 || a > 1) throw new Error('Domain error: acos');
          return fromRadians(Math.acos(a), angleMode);
        case 'atan':
        case 'arctan':
          return fromRadians(Math.atan(a), angleMode);
        case 'sinh': return Math.sinh(a);
        case 'cosh': return Math.cosh(a);
        case 'tanh': return Math.tanh(a);
        case 'asinh': return Math.asinh(a);
        case 'acosh':
          if (a < 1) throw new Error('Domain error: acosh');
          return Math.acosh(a);
        case 'atanh':
          if (a <= -1 || a >= 1) throw new Error('Domain error: atanh');
          return Math.atanh(a);
        case 'ln':
          if (a <= 0) throw new Error('Domain error: ln');
          return Math.log(a);
        case 'log':
        case 'log10':
          if (a <= 0) throw new Error('Domain error: log');
          return Math.log10(a);
        case 'log2':
          if (a <= 0) throw new Error('Domain error: log2');
          return Math.log2(a);
        case 'exp': return Math.exp(a);
        case 'pow10': return Math.pow(10, a);
        case 'pow2': return Math.pow(2, a);
        case 'sqrt':
          if (a < 0) throw new Error('Domain error: sqrt of negative');
          return Math.sqrt(a);
        case 'cbrt': return Math.cbrt(a);
        case 'root':
          if (b === 0) throw new Error('0th root undefined');
          if (a < 0 && b % 2 === 0) throw new Error('Even root of negative');
          return a < 0 ? -Math.pow(-a, 1 / b) : Math.pow(a, 1 / b);
        case 'abs': return Math.abs(a);
        case 'floor': return Math.floor(a);
        case 'ceil': return Math.ceil(a);
        case 'round': return Math.round(a);
        case 'sign': return Math.sign(a);
        case 'fact': return factorial(a);
        case 'ncr': return nCr(a, b);
        case 'npr': return nPr(a, b);
        case 'gcd': return gcd(a, b);
        case 'lcm': return lcm(a, b);
        case 'max': return Math.max(...args);
        case 'min': return Math.min(...args);
        default:
          throw new Error(`Unknown function: ${name}`);
      }
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end of expression');

      if (tok.type === 'number') {
        consume();
        return tok.value;
      }

      if (tok.type === 'ident') {
        consume();
        const lower = tok.value.toLowerCase();
        if (peek()?.type === 'lparen') {
          consume();
          const args = [];
          if (peek()?.type !== 'rparen') {
            args.push(parseExpression());
            while (peek()?.type === 'comma') {
              consume();
              args.push(parseExpression());
            }
          }
          if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
          consume();
          return callFunction(tok.value, args);
        }

        if (lower === 'ans') return ans;
        if (Object.prototype.hasOwnProperty.call(vars, tok.value)) return vars[tok.value];
        if (Object.prototype.hasOwnProperty.call(vars, lower)) return vars[lower];
        if (Object.prototype.hasOwnProperty.call(CONSTANTS, tok.value)) return CONSTANTS[tok.value];
        if (Object.prototype.hasOwnProperty.call(CONSTANTS, lower)) return CONSTANTS[lower];
        throw new Error(`Unknown identifier: ${tok.value}`);
      }

      if (tok.type === 'lparen') {
        consume();
        const val = parseExpression();
        if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
        consume();
        return val;
      }

      throw new Error(`Unexpected token: ${tok.value}`);
    }

    const result = parseExpression();
    if (pos < tokens.length) throw new Error(`Unexpected token: ${tokens[pos].value}`);
    return result;
  }

  const api = { factorial, nCr, nPr, cleanNumber, formatResult, tokenize, evaluate };
  root.OmniCalc = Object.assign(root.OmniCalc || {}, { MathEngine: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
