/**
 * Matrix & Equation Solver engine.
 */
(function (root) {
  const { cleanNumber } =
    root.OmniCalc?.MathEngine || (typeof require === 'function' ? require('./math-engine.js') : {});

  function addMatrices(A, B) {
    return A.map((row, i) => row.map((v, j) => cleanNumber(v + B[i][j])));
  }

  function subMatrices(A, B) {
    return A.map((row, i) => row.map((v, j) => cleanNumber(v - B[i][j])));
  }

  function mulMatrices(A, B) {
    const n = A.length;
    const m = B[0].length;
    const kLen = B.length;
    const res = Array.from({ length: n }, () => Array(m).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        let sum = 0;
        for (let k = 0; k < kLen; k++) sum += A[i][k] * B[k][j];
        res[i][j] = cleanNumber(sum);
      }
    }
    return res;
  }

  function transposeMatrix(A) {
    const rows = A.length;
    const cols = A[0].length;
    const res = Array.from({ length: cols }, () => Array(rows).fill(0));
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) res[j][i] = cleanNumber(A[i][j]);
    }
    return res;
  }

  function traceMatrix(A) {
    let sum = 0;
    for (let i = 0; i < A.length; i++) sum += A[i][i];
    return cleanNumber(sum);
  }

  function determinant(A) {
    const n = A.length;
    const M = A.map((r) => [...r]);
    let det = 1;
    for (let i = 0; i < n; i++) {
      let pivot = i;
      for (let r = i + 1; r < n; r++) {
        if (Math.abs(M[r][i]) > Math.abs(M[pivot][i])) pivot = r;
      }
      if (Math.abs(M[pivot][i]) < 1e-12) return 0;
      if (pivot !== i) {
        [M[i], M[pivot]] = [M[pivot], M[i]];
        det = -det;
      }
      det *= M[i][i];
      for (let r = i + 1; r < n; r++) {
        const factor = M[r][i] / M[i][i];
        for (let c = i; c < n; c++) M[r][c] -= factor * M[i][c];
      }
    }
    return cleanNumber(det);
  }

  function inverseMatrix(A) {
    const n = A.length;
    const aug = A.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);

    for (let i = 0; i < n; i++) {
      let pivot = i;
      for (let r = i + 1; r < n; r++) {
        if (Math.abs(aug[r][i]) > Math.abs(aug[pivot][i])) pivot = r;
      }
      if (Math.abs(aug[pivot][i]) < 1e-12) throw new Error('Matrix is singular (determinant is 0)');
      if (pivot !== i) [aug[i], aug[pivot]] = [aug[pivot], aug[i]];
      const div = aug[i][i];
      for (let c = 0; c < 2 * n; c++) aug[i][c] /= div;
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const factor = aug[r][i];
        for (let c = 0; c < 2 * n; c++) aug[r][c] -= factor * aug[i][c];
      }
    }
    return aug.map((row) => row.slice(n).map(cleanNumber));
  }

  function solveLinearSystem(A, b) {
    const n = A.length;
    const aug = A.map((row, i) => [...row, b[i]]);

    for (let i = 0; i < n; i++) {
      let pivot = i;
      for (let r = i + 1; r < n; r++) {
        if (Math.abs(aug[r][i]) > Math.abs(aug[pivot][i])) pivot = r;
      }
      if (Math.abs(aug[pivot][i]) < 1e-12) throw new Error('No unique solution (singular system)');
      if (pivot !== i) [aug[i], aug[pivot]] = [aug[pivot], aug[i]];
      const div = aug[i][i];
      for (let c = i; c <= n; c++) aug[i][c] /= div;
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const factor = aug[r][i];
        for (let c = i; c <= n; c++) aug[r][c] -= factor * aug[i][c];
      }
    }
    return aug.map((row) => cleanNumber(row[n]));
  }

  function solveQuadratic(a, b, c) {
    if (a === 0) {
      if (b === 0) {
        return c === 0
          ? { type: 'Infinite solutions (0 = 0)', roots: [] }
          : { type: 'No solution', roots: [] };
      }
      return { type: 'Linear root', roots: [String(cleanNumber(-c / b))] };
    }

    const disc = b * b - 4 * a * c;
    if (Math.abs(disc) < 1e-12) {
      return { type: 'Repeated real root', roots: [`x = ${cleanNumber(-b / (2 * a))}`] };
    }
    if (disc > 0) {
      const sqrtD = Math.sqrt(disc);
      return {
        type: 'Two real roots',
        roots: [`x₁ = ${cleanNumber((-b + sqrtD) / (2 * a))}`, `x₂ = ${cleanNumber((-b - sqrtD) / (2 * a))}`],
      };
    }
    const real = cleanNumber(-b / (2 * a));
    const imag = cleanNumber(Math.sqrt(-disc) / (2 * a));
    return {
      type: 'Complex conjugate roots',
      roots: [`x₁ = ${real} + ${imag}i`, `x₂ = ${real} - ${imag}i`],
    };
  }

  const api = {
    addMatrices,
    subMatrices,
    mulMatrices,
    transposeMatrix,
    traceMatrix,
    determinant,
    inverseMatrix,
    solveLinearSystem,
    solveQuadratic,
  };
  root.OmniCalc = Object.assign(root.OmniCalc || {}, { Matrix: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
