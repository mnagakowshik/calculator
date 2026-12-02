(function () {
  const { evaluate, formatResult, cleanNumber } = window.OmniCalc.MathEngine;
  const {
    WORD_BITS,
    RADIX_MAP,
    formatAllBases,
    applyProgrammerOp,
    applyBitwiseNot,
    toggleBit,
    maskSigned,
  } = window.OmniCalc.Programmer;
  const {
    addMatrices,
    subMatrices,
    mulMatrices,
    transposeMatrix,
    traceMatrix,
    determinant,
    inverseMatrix,
    solveLinearSystem,
    solveQuadratic,
  } = window.OmniCalc.Matrix;
  const { UNIT_CATEGORIES, convertUnit } = window.OmniCalc.Converter;
  const { GraphEngine } = window.OmniCalc;

// ============================================================================
// Global App State
// ============================================================================
const state = {
  mode: 'standard',
  angleMode: 'DEG',
  isSecond: false,
  expr: '',
  display: '0',
  justEvaluated: false,
  ans: 0,
  memory: 0,
  hasMemory: false,
  history: [],
  // Programmer state
  prog: {
    wordSize: 'QWORD',
    base: 'DEC',
    currentStr: '0',
    pendingVal: null,
    pendingOp: null,
    resetNext: true,
    value: 0n,
    showBits: false,
  },
  // Graphing
  graphFns: [
    { expr: 'sin(x)', color: '#3b82f6', visible: true },
    { expr: 'x^2 / 4 - 2', color: '#10b981', visible: true },
  ],
  // Converter
  convCategory: 'Length',
};

const GRAPH_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];

// ============================================================================
// DOM Elements
// ============================================================================
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

const calcExprEl = $('#calc-expression');
const calcDisplayEl = $('#calc-display');
const angleToggleBtn = $('#angle-toggle');
const angleBadgeEl = $('#angle-badge');
const memoryBadgeEl = $('#memory-badge');
const secondBadgeEl = $('#second-badge');
const historyDrawer = $('#history-drawer');
const historyListEl = $('#history-list');
const drawerBackdrop = $('#drawer-backdrop');

let graphEngine = null;

// ============================================================================
// Theme & Layout Initialization
// ============================================================================
function initTheme() {
  const saved = localStorage.getItem('omnicalc-theme');
  const preferred = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', saved || preferred);
}

$('#theme-toggle').addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('omnicalc-theme', next);
  if (graphEngine) graphEngine.render();
});

// History drawer responsive toggle
function setHistoryOpen(open) {
  if (open) {
    historyDrawer.classList.remove('collapsed');
    if (window.innerWidth <= 960) drawerBackdrop.classList.remove('hidden');
  } else {
    historyDrawer.classList.add('collapsed');
    drawerBackdrop.classList.add('hidden');
  }
}

if (window.innerWidth <= 960) {
  historyDrawer.classList.add('collapsed');
}

$('#history-toggle').addEventListener('click', () => {
  setHistoryOpen(historyDrawer.classList.contains('collapsed'));
});
$('#close-history-btn').addEventListener('click', () => setHistoryOpen(false));
drawerBackdrop.addEventListener('click', () => setHistoryOpen(false));

$('#clear-history-btn').addEventListener('click', () => {
  state.history = [];
  renderHistory();
});

function addHistory(expr, result) {
  state.history.unshift({ expr, result });
  if (state.history.length > 50) state.history.pop();
  renderHistory();
}

function renderHistory() {
  if (state.history.length === 0) {
    historyListEl.innerHTML = '<div class="history-empty">No calculations yet.</div>';
    return;
  }
  historyListEl.innerHTML = '';
  for (const item of state.history) {
    const btn = document.createElement('button');
    btn.className = 'history-item';
    btn.innerHTML = `
      <span class="history-item-expr">${escapeHtml(item.expr)}</span>
      <span class="history-item-res">${escapeHtml(item.result)}</span>
    `;
    btn.addEventListener('click', () => {
      if (state.mode !== 'standard' && state.mode !== 'scientific') {
        switchMode('scientific');
      }
      state.expr = item.expr;
      state.display = item.result;
      state.justEvaluated = true;
      updateCalcDisplay();
      if (window.innerWidth <= 960) setHistoryOpen(false);
    });
    historyListEl.appendChild(btn);
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// ============================================================================
// Mode Switching
// ============================================================================
function switchMode(mode) {
  state.mode = mode;
  $$('.mode-tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.mode === mode));
  $$('.calc-panel').forEach((p) => p.classList.remove('active'));

  const isCalc = mode === 'standard' || mode === 'scientific';
  if (isCalc) {
    $('#panel-calc').classList.add('active');
    $('#keypad-standard').classList.toggle('hidden', mode !== 'standard');
    $('#keypad-scientific').classList.toggle('hidden', mode !== 'scientific');
  } else {
    $(`#panel-${mode}`).classList.add('active');
  }

  const showAngle = mode === 'scientific' || mode === 'graphing';
  angleToggleBtn.classList.toggle('hidden', !showAngle);
  angleBadgeEl.classList.toggle('hidden', mode !== 'scientific');

  if (mode === 'graphing') {
    if (!graphEngine) initGraphing();
    requestAnimationFrame(() => graphEngine.render());
  }
}

$$('.mode-tab').forEach((tab) => {
  tab.addEventListener('click', () => switchMode(tab.dataset.mode));
});

// Angle Mode Toggle
const ANGLE_MODES = ['DEG', 'RAD', 'GRAD'];
angleToggleBtn.addEventListener('click', () => {
  const idx = ANGLE_MODES.indexOf(state.angleMode);
  state.angleMode = ANGLE_MODES[(idx + 1) % ANGLE_MODES.length];
  angleToggleBtn.textContent = state.angleMode;
  angleBadgeEl.textContent = state.angleMode;
  if (graphEngine) graphEngine.setAngleMode(state.angleMode);
});

// ============================================================================
// Standard & Scientific Calculator Logic
// ============================================================================
function updateCalcDisplay() {
  calcExprEl.textContent = state.expr;
  calcDisplayEl.textContent = state.display;
  memoryBadgeEl.classList.toggle('hidden', !state.hasMemory);
  secondBadgeEl.classList.toggle('hidden', !state.isSecond);
}

const SECOND_MAP = {
  'trig-sin': { label1: 'sin', ins1: 'sin(', label2: 'sin⁻¹', ins2: 'asin(' },
  'trig-cos': { label1: 'cos', ins1: 'cos(', label2: 'cos⁻¹', ins2: 'acos(' },
  'trig-tan': { label1: 'tan', ins1: 'tan(', label2: 'tan⁻¹', ins2: 'atan(' },
  'hyp-sinh': { label1: 'sinh', ins1: 'sinh(', label2: 'sinh⁻¹', ins2: 'asinh(' },
  'hyp-cosh': { label1: 'cosh', ins1: 'cosh(', label2: 'cosh⁻¹', ins2: 'acosh(' },
  'pow-sq': { label1: 'x²', ins1: '^2', label2: 'x³', ins2: '^3' },
  'root-sq': { label1: '√x', ins1: 'sqrt(', label2: '³√x', ins2: 'cbrt(' },
  'pow-xy': { label1: 'xʸ', ins1: '^', label2: 'ʸ√x', ins2: 'root(' },
  'exp-10': { label1: '10ˣ', ins1: '10^', label2: '2ˣ', ins2: '2^' },
  'log-10': { label1: 'log', ins1: 'log(', label2: 'log₂', ins2: 'log2(' },
};

function syncSecondLabels() {
  $('#btn-2nd').classList.toggle('active-2nd', state.isSecond);
  $$('[data-sci]').forEach((btn) => {
    const cfg = SECOND_MAP[btn.dataset.sci];
    if (!cfg) return;
    btn.textContent = state.isSecond ? cfg.label2 : cfg.label1;
  });
  updateCalcDisplay();
}

function insertToken(token) {
  const isBinaryOp = ['+', '-', '×', '÷', '^', ' mod '].includes(token);

  if (state.justEvaluated) {
    if (isBinaryOp || token === '^2' || token === '^3' || token === '!') {
      state.expr = (state.display === 'Error' ? '0' : state.display) + token;
    } else {
      state.expr = token;
    }
    state.justEvaluated = false;
  } else {
    if (state.expr === '' && isBinaryOp) {
      state.expr = '0' + token;
    } else {
      state.expr += token;
    }
  }

  state.display = state.expr || '0';
  updateCalcDisplay();
}

function evaluateCurrent() {
  if (!state.expr.trim()) return;
  try {
    // Auto-close any unclosed parentheses for convenience
    const openCount = (state.expr.match(/\(/g) || []).length;
    const closeCount = (state.expr.match(/\)/g) || []).length;
    let balancedExpr = state.expr;
    if (openCount > closeCount) {
      balancedExpr += ')'.repeat(openCount - closeCount);
    }

    const val = evaluate(balancedExpr, { angleMode: state.angleMode, ans: state.ans });
    const formatted = formatResult(val);
    state.ans = Number.isFinite(val) ? cleanNumber(val) : 0;
    addHistory(balancedExpr, formatted);
    state.expr = balancedExpr + ' =';
    state.display = formatted;
    state.justEvaluated = true;
  } catch (err) {
    state.display = 'Error';
    state.expr = err.message || 'Invalid expression';
    state.justEvaluated = true;
  }
  updateCalcDisplay();
}

function applyUnaryImmediate(fn) {
  let targetVal;
  try {
    if (state.justEvaluated || !state.expr) {
      targetVal = Number(state.display);
    } else {
      targetVal = evaluate(state.expr, { angleMode: state.angleMode, ans: state.ans });
    }
    if (Number.isNaN(targetVal)) throw new Error('Invalid input');
    const res = fn(targetVal);
    const formatted = formatResult(res);
    state.ans = Number.isFinite(res) ? cleanNumber(res) : 0;
    state.expr = formatted;
    state.display = formatted;
    state.justEvaluated = true;
  } catch {
    state.display = 'Error';
    state.justEvaluated = true;
  }
  updateCalcDisplay();
}

function handleCalcAction(action) {
  switch (action) {
    case 'clear':
      state.expr = '';
      state.display = '0';
      state.justEvaluated = false;
      updateCalcDisplay();
      break;
    case 'ce':
      if (state.justEvaluated) {
        state.expr = '';
        state.display = '0';
        state.justEvaluated = false;
      } else {
        state.expr = state.expr.replace(/[0-9.]+$/, '');
        state.display = state.expr || '0';
      }
      updateCalcDisplay();
      break;
    case 'backspace':
      if (state.justEvaluated) {
        state.expr = '';
        state.display = '0';
        state.justEvaluated = false;
      } else {
        state.expr = state.expr.slice(0, -1);
        state.display = state.expr || '0';
      }
      updateCalcDisplay();
      break;
    case 'equals':
      evaluateCurrent();
      break;
    case 'negate':
      applyUnaryImmediate((x) => -x);
      break;
    case 'percent':
      applyUnaryImmediate((x) => x / 100);
      break;
    case 'reciprocal':
      applyUnaryImmediate((x) => {
        if (x === 0) throw new Error('Division by zero');
        return 1 / x;
      });
      break;
    case 'square':
      applyUnaryImmediate((x) => x * x);
      break;
    case 'sqrt':
      applyUnaryImmediate((x) => {
        if (x < 0) throw new Error('Negative sqrt');
        return Math.sqrt(x);
      });
      break;
    case 'toggle-2nd':
      state.isSecond = !state.isSecond;
      syncSecondLabels();
      break;
  }
}

$('#panel-calc').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.insert !== undefined) {
    insertToken(btn.dataset.insert);
  } else if (btn.dataset.action) {
    handleCalcAction(btn.dataset.action);
  } else if (btn.dataset.sci) {
    const cfg = SECOND_MAP[btn.dataset.sci];
    if (cfg) insertToken(state.isSecond ? cfg.ins2 : cfg.ins1);
  } else if (btn.dataset.mem) {
    const current = Number(state.display);
    const val = Number.isFinite(current) ? current : 0;
    if (btn.dataset.mem === 'MC') {
      state.memory = 0;
      state.hasMemory = false;
    } else if (btn.dataset.mem === 'MR') {
      insertToken(String(state.memory));
    } else if (btn.dataset.mem === 'MS') {
      state.memory = val;
      state.hasMemory = true;
    } else if (btn.dataset.mem === 'M+') {
      state.memory += val;
      state.hasMemory = true;
    } else if (btn.dataset.mem === 'M-') {
      state.memory -= val;
      state.hasMemory = true;
    }
    updateCalcDisplay();
  }
});

$('#copy-result-btn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(state.display);
    const span = $('#copy-result-btn span');
    span.textContent = 'Copied!';
    setTimeout(() => {
      span.textContent = 'Copy';
    }, 1200);
  } catch {
    // Clipboard unavailable
  }
});

// ============================================================================
// Keyboard Support (Standard & Scientific)
// ============================================================================
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') {
    return;
  }
  if (state.mode !== 'standard' && state.mode !== 'scientific') return;

  const k = e.key;
  if (/^[0-9.()]$/.test(k)) {
    e.preventDefault();
    insertToken(k);
  } else if (k === '+') {
    e.preventDefault();
    insertToken('+');
  } else if (k === '-') {
    e.preventDefault();
    insertToken('-');
  } else if (k === '*') {
    e.preventDefault();
    insertToken('×');
  } else if (k === '/') {
    e.preventDefault();
    insertToken('÷');
  } else if (k === '^') {
    e.preventDefault();
    insertToken('^');
  } else if (k === '!') {
    e.preventDefault();
    insertToken('!');
  } else if (k === 'Enter' || k === '=') {
    e.preventDefault();
    handleCalcAction('equals');
  } else if (k === 'Backspace') {
    e.preventDefault();
    handleCalcAction('backspace');
  } else if (k === 'Escape') {
    e.preventDefault();
    handleCalcAction('clear');
  }
});

// ============================================================================
// Graphing Mode
// ============================================================================
function initGraphing() {
  const canvas = $('#graph-canvas');
  const traceEl = $('#graph-trace');
  graphEngine = new GraphEngine(canvas, {
    angleMode: state.angleMode,
    onTrace: (info) => {
      if (!info) {
        traceEl.textContent = 'Hover or drag to explore';
        return;
      }
      const parts = info.values.map((v) => `${v.expr}: ${v.y === null ? '—' : v.y}`);
      traceEl.textContent = `x = ${info.x}  |  ${parts.join('  •  ')}`;
    },
  });

  const ro = new ResizeObserver(() => graphEngine.render());
  ro.observe($('.graph-canvas-wrap'));
  renderGraphFnList();
}

function renderGraphFnList() {
  const listEl = $('#graph-fn-list');
  listEl.innerHTML = '';
  state.graphFns.forEach((fn, idx) => {
    const row = document.createElement('div');
    row.className = 'graph-fn-row';
    row.innerHTML = `
      <span class="fn-color-dot" style="background:${fn.color}"></span>
      <span class="fn-prefix">f${idx + 1}(x) =</span>
      <input class="fn-input" type="text" value="${escapeHtml(fn.expr)}" placeholder="e.g. sin(x)" />
      <button class="pill-btn" data-toggle="${idx}">${fn.visible ? 'Hide' : 'Show'}</button>
      <button class="icon-btn" data-remove="${idx}" title="Remove">✕</button>
    `;

    const input = row.querySelector('.fn-input');
    input.addEventListener('input', () => {
      state.graphFns[idx].expr = input.value;
      if (graphEngine) graphEngine.setFunctions(state.graphFns);
    });

    row.querySelector('[data-toggle]').addEventListener('click', () => {
      state.graphFns[idx].visible = !state.graphFns[idx].visible;
      renderGraphFnList();
      if (graphEngine) graphEngine.setFunctions(state.graphFns);
    });

    row.querySelector('[data-remove]').addEventListener('click', () => {
      state.graphFns.splice(idx, 1);
      renderGraphFnList();
      if (graphEngine) graphEngine.setFunctions(state.graphFns);
    });

    listEl.appendChild(row);
  });
  if (graphEngine) graphEngine.setFunctions(state.graphFns);
}

$('#graph-zoom-in').addEventListener('click', () => graphEngine?.zoom(1.3));
$('#graph-zoom-out').addEventListener('click', () => graphEngine?.zoom(1 / 1.3));
$('#graph-reset').addEventListener('click', () => graphEngine?.resetView());
$('#graph-add-fn').addEventListener('click', () => {
  const color = GRAPH_COLORS[state.graphFns.length % GRAPH_COLORS.length];
  state.graphFns.push({ expr: '', color, visible: true });
  renderGraphFnList();
});

$$('.preset-chips .chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const color = GRAPH_COLORS[state.graphFns.length % GRAPH_COLORS.length];
    state.graphFns.push({ expr: chip.dataset.preset, color, visible: true });
    renderGraphFnList();
  });
});

// ============================================================================
// Programmer Mode
// ============================================================================
function syncProgrammerUI() {
  const p = state.prog;
  const bases = formatAllBases(p.value, p.wordSize);
  $('#base-val-HEX').textContent = bases.HEX;
  $('#base-val-DEC').textContent = bases.DEC;
  $('#base-val-OCT').textContent = bases.OCT;
  $('#base-val-BIN').textContent = bases.BIN;
  $('#prog-main').textContent = bases[p.base];
  $('#prog-expr').textContent =
    p.pendingOp && p.pendingVal !== null ? `${p.pendingVal.toString(RADIX_MAP[p.base]).toUpperCase()} ${p.pendingOp}` : '';

  $$('.base-row').forEach((row) => row.classList.toggle('active', row.dataset.base === p.base));

  // Enable/disable digits according to active base
  $$('[data-pdigit]').forEach((btn) => {
    const d = btn.dataset.pdigit;
    const val = parseInt(d, 16);
    btn.disabled = val >= RADIX_MAP[p.base];
  });

  if (p.showBits) renderBitToggles();
}

function renderBitToggles() {
  const panel = $('#prog-bits-panel');
  const bits = WORD_BITS[state.prog.wordSize];
  const uVal = BigInt.asUintN(bits, state.prog.value);
  panel.innerHTML = '';

  for (let high = bits - 4; high >= 0; high -= 4) {
    const group = document.createElement('div');
    group.className = 'nibble-group';
    const bitsRow = document.createElement('div');
    bitsRow.className = 'nibble-bits';

    for (let b = high + 3; b >= high; b--) {
      const isOn = ((uVal >> BigInt(b)) & 1n) === 1n;
      const btn = document.createElement('button');
      btn.className = `bit-btn${isOn ? ' on' : ''}`;
      btn.textContent = isOn ? '1' : '0';
      btn.addEventListener('click', () => {
        state.prog.value = toggleBit(state.prog.value, b, state.prog.wordSize);
        state.prog.resetNext = true;
        syncProgrammerUI();
      });
      bitsRow.appendChild(btn);
    }

    const idxLabel = document.createElement('span');
    idxLabel.className = 'nibble-idx';
    idxLabel.textContent = `${high + 3}..${high}`;
    group.append(bitsRow, idxLabel);
    panel.appendChild(group);
  }
}

$('#prog-bit-toggle-btn').addEventListener('click', () => {
  state.prog.showBits = !state.prog.showBits;
  $('#prog-bits-panel').classList.toggle('hidden', !state.prog.showBits);
  $('#prog-bit-toggle-btn').classList.toggle('active', state.prog.showBits);
  syncProgrammerUI();
});

$$('[data-word]').forEach((btn) => {
  btn.addEventListener('click', () => {
    $$('[data-word]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    state.prog.wordSize = btn.dataset.word;
    state.prog.value = maskSigned(state.prog.value, state.prog.wordSize);
    syncProgrammerUI();
  });
});

$$('.base-row').forEach((row) => {
  row.addEventListener('click', () => {
    state.prog.base = row.dataset.base;
    state.prog.resetNext = true;
    syncProgrammerUI();
  });
});

$('#panel-programmer').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const p = state.prog;
  const radix = BigInt(RADIX_MAP[p.base]);

  if (btn.dataset.pdigit !== undefined) {
    const digit = BigInt(parseInt(btn.dataset.pdigit, 16));
    if (p.resetNext) {
      p.value = maskSigned(digit, p.wordSize);
      p.resetNext = false;
    } else {
      const sign = p.value < 0n ? -1n : 1n;
      const abs = p.value < 0n ? -p.value : p.value;
      p.value = maskSigned(sign * (abs * radix + digit), p.wordSize);
    }
    syncProgrammerUI();
  } else if (btn.dataset.pop) {
    if (p.pendingOp && p.pendingVal !== null && !p.resetNext) {
      try {
        p.value = applyProgrammerOp(p.pendingVal, p.value, p.pendingOp, p.wordSize);
      } catch {
        p.value = 0n;
      }
    }
    p.pendingVal = p.value;
    p.pendingOp = btn.dataset.pop;
    p.resetNext = true;
    syncProgrammerUI();
  } else if (btn.dataset.paction) {
    const act = btn.dataset.paction;
    if (act === 'clear') {
      p.value = 0n;
      p.pendingVal = null;
      p.pendingOp = null;
      p.resetNext = true;
    } else if (act === 'backspace') {
      p.value = maskSigned(p.value / radix, p.wordSize);
    } else if (act === 'negate') {
      p.value = maskSigned(-p.value, p.wordSize);
    } else if (act === 'not') {
      p.value = applyBitwiseNot(p.value, p.wordSize);
      p.resetNext = true;
    } else if (act === 'equals') {
      if (p.pendingOp && p.pendingVal !== null) {
        try {
          p.value = applyProgrammerOp(p.pendingVal, p.value, p.pendingOp, p.wordSize);
        } catch {
          p.value = 0n;
        }
        p.pendingVal = null;
        p.pendingOp = null;
        p.resetNext = true;
      }
    }
    syncProgrammerUI();
  }
});

// ============================================================================
// Matrix & Equations Mode
// ============================================================================
$$('[data-msub]').forEach((btn) => {
  btn.addEventListener('click', () => {
    $$('[data-msub]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    $$('.msub-view').forEach((v) => v.classList.remove('active'));
    $(`#msub-${btn.dataset.msub}`).classList.add('active');
  });
});

function buildMatrixGrids(size) {
  ['a', 'b'].forEach((id) => {
    const container = $(`#matrix-${id}-grid`);
    container.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    container.innerHTML = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const input = document.createElement('input');
        input.type = 'number';
        input.step = 'any';
        input.className = 'matrix-cell';
        input.value = r === c ? '1' : '0';
        input.dataset.r = r;
        input.dataset.c = c;
        container.appendChild(input);
      }
    }
  });
}

function readMatrix(id) {
  const size = Number($('#matrix-size').value);
  const cells = $$(`#matrix-${id}-grid .matrix-cell`);
  const M = Array.from({ length: size }, () => Array(size).fill(0));
  cells.forEach((cell) => {
    M[Number(cell.dataset.r)][Number(cell.dataset.c)] = Number(cell.value) || 0;
  });
  return M;
}

function renderMatrixResult(title, val) {
  const el = $('#matrix-result');
  if (typeof val === 'number') {
    el.innerHTML = `<div class="muted" style="margin-bottom:6px">${escapeHtml(title)}</div><div><strong>${val}</strong></div>`;
    return;
  }
  const cols = val[0].length;
  const cellsHtml = val
    .flat()
    .map((v) => `<span style="text-align:right">${v}</span>`)
    .join('');
  el.innerHTML = `
    <div class="muted" style="margin-bottom:8px">${escapeHtml(title)}</div>
    <div class="result-matrix" style="grid-template-columns: repeat(${cols}, minmax(40px, auto))">${cellsHtml}</div>
  `;
}

$('#matrix-size').addEventListener('change', (e) => buildMatrixGrids(Number(e.target.value)));
$('#matrix-clear').addEventListener('click', () => {
  $$('.matrix-cell').forEach((c) => {
    c.value = '0';
  });
});
$('#matrix-fill-sample').addEventListener('click', () => {
  const size = Number($('#matrix-size').value);
  $$('#matrix-a-grid .matrix-cell').forEach((c, idx) => {
    c.value = String((idx % size) + Math.floor(idx / size) + 1);
  });
  $$('#matrix-b-grid .matrix-cell').forEach((c, idx) => {
    c.value = String(((idx * 2 + 1) % 7) - 2);
  });
});

$$('[data-mop]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const op = btn.dataset.mop;
    const A = readMatrix('a');
    const B = readMatrix('b');
    try {
      if (op === 'add') renderMatrixResult('A + B =', addMatrices(A, B));
      else if (op === 'sub') renderMatrixResult('A − B =', subMatrices(A, B));
      else if (op === 'mul') renderMatrixResult('A × B =', mulMatrices(A, B));
      else if (op === 'det') renderMatrixResult('det(A) =', determinant(A));
      else if (op === 'inv') renderMatrixResult('A⁻¹ =', inverseMatrix(A));
      else if (op === 'trans') renderMatrixResult('Aᵀ =', transposeMatrix(A));
      else if (op === 'trace') renderMatrixResult('tr(A) =', traceMatrix(A));
    } catch (err) {
      $('#matrix-result').innerHTML = `<span class="danger-text">${escapeHtml(err.message)}</span>`;
    }
  });
});

// Linear System UI
function buildLinearGrid(n) {
  const grid = $('#linear-grid');
  const vars = ['x', 'y', 'z'];
  grid.innerHTML = '';
  for (let r = 0; r < n; r++) {
    const row = document.createElement('div');
    row.className = 'linear-row';
    let html = '';
    for (let c = 0; c < n; c++) {
      html += `<input type="number" step="any" class="matrix-cell lin-a" data-r="${r}" data-c="${c}" value="${r === c ? 1 : 0}" />`;
      html += `<span>${vars[c]}${c < n - 1 ? ' +' : ' ='}</span>`;
    }
    html += `<input type="number" step="any" class="matrix-cell lin-b" data-r="${r}" value="${r + 1}" />`;
    row.innerHTML = html;
    grid.appendChild(row);
  }
}

$('#linear-size').addEventListener('change', (e) => buildLinearGrid(Number(e.target.value)));
$('#linear-solve-btn').addEventListener('click', () => {
  const n = Number($('#linear-size').value);
  const A = Array.from({ length: n }, () => Array(n).fill(0));
  const b = Array(n).fill(0);
  $$('.lin-a').forEach((inp) => {
    A[Number(inp.dataset.r)][Number(inp.dataset.c)] = Number(inp.value) || 0;
  });
  $$('.lin-b').forEach((inp) => {
    b[Number(inp.dataset.r)] = Number(inp.value) || 0;
  });
  try {
    const sol = solveLinearSystem(A, b);
    const vars = ['x', 'y', 'z'];
    $('#linear-result').innerHTML = sol.map((v, i) => `<div><strong>${vars[i]} = ${v}</strong></div>`).join('');
  } catch (err) {
    $('#linear-result').innerHTML = `<span class="danger-text">${escapeHtml(err.message)}</span>`;
  }
});

// Quadratic Solver UI
function runQuadratic() {
  const a = Number($('#quad-a').value) || 0;
  const b = Number($('#quad-b').value) || 0;
  const c = Number($('#quad-c').value) || 0;
  const res = solveQuadratic(a, b, c);
  $('#quad-result').innerHTML = `
    <div class="muted" style="margin-bottom:6px">${escapeHtml(res.type)}</div>
    ${res.roots.map((r) => `<div><strong>${escapeHtml(r)}</strong></div>`).join('')}
  `;
}
$('#quad-solve-btn').addEventListener('click', runQuadratic);

// ============================================================================
// Unit Converter Mode
// ============================================================================
function initConverter() {
  const catContainer = $('#conv-categories');
  Object.keys(UNIT_CATEGORIES).forEach((cat) => {
    const btn = document.createElement('button');
    btn.className = `pill-btn${cat === state.convCategory ? ' active' : ''}`;
    btn.textContent = cat;
    btn.addEventListener('click', () => {
      state.convCategory = cat;
      $$('#conv-categories .pill-btn').forEach((b) => b.classList.toggle('active', b.textContent === cat));
      populateConvUnits();
      runConversion();
    });
    catContainer.appendChild(btn);
  });
  populateConvUnits();
  runConversion();
}

function populateConvUnits() {
  const units = UNIT_CATEGORIES[state.convCategory].units;
  const fromSel = $('#conv-from-unit');
  const toSel = $('#conv-to-unit');
  const keys = Object.keys(units);
  fromSel.innerHTML = keys.map((k) => `<option value="${k}">${units[k].name}</option>`).join('');
  toSel.innerHTML = keys.map((k) => `<option value="${k}">${units[k].name}</option>`).join('');
  if (keys.length > 1) toSel.selectedIndex = 1;
}

function runConversion() {
  const val = Number($('#conv-from-val').value);
  if ($('#conv-from-val').value === '' || Number.isNaN(val)) {
    $('#conv-to-val').value = '';
    return;
  }
  const from = $('#conv-from-unit').value;
  const to = $('#conv-to-unit').value;
  const out = convertUnit(val, state.convCategory, from, to);
  $('#conv-to-val').value = formatResult(out);
}

$('#conv-from-val').addEventListener('input', runConversion);
$('#conv-from-unit').addEventListener('change', runConversion);
$('#conv-to-unit').addEventListener('change', runConversion);
$('#conv-swap').addEventListener('click', () => {
  const fromSel = $('#conv-from-unit');
  const toSel = $('#conv-to-unit');
  const tmp = fromSel.value;
  fromSel.value = toSel.value;
  toSel.value = tmp;
  runConversion();
});

// ============================================================================
// Boot
// ============================================================================
initTheme();
switchMode('standard');
updateCalcDisplay();
syncProgrammerUI();
buildMatrixGrids(3);
buildLinearGrid(3);
runQuadratic();
initConverter();
})();
