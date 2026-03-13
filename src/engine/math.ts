import seedrandom from "seedrandom";

// ── Seeded RNG ──────────────────────────────────────────────────────────────

export function createRng(seed: string | number = "ml-debugger") {
  return seedrandom(String(seed));
}

/** Shuffle array in place (Fisher-Yates) using seeded RNG */
export function shuffle<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Sample from standard normal distribution (Box-Muller) */
export function randn(rng: () => number): number {
  let u = 0,
    v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

// ── Vector / Matrix ops (flat Float64Array) ─────────────────────────────────

export function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** Matrix multiply: A (m×k) × B (k×n) → C (m×n), row-major flat arrays */
export function matMul(
  A: number[],
  B: number[],
  m: number,
  k: number,
  n: number
): number[] {
  const C = new Array(m * n).fill(0);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let p = 0; p < k; p++) {
        s += A[i * k + p] * B[p * n + j];
      }
      C[i * n + j] = s;
    }
  }
  return C;
}

export function transpose(A: number[], rows: number, cols: number): number[] {
  const T = new Array(rows * cols);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      T[j * rows + i] = A[i * cols + j];
    }
  }
  return T;
}

// ── Statistics ──────────────────────────────────────────────────────────────

export function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}

export function variance(arr: number[]): number {
  const m = mean(arr);
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += (arr[i] - m) ** 2;
  return s / arr.length;
}

export function std(arr: number[]): number {
  return Math.sqrt(variance(arr));
}

export function min(arr: number[]): number {
  let m = Infinity;
  for (let i = 0; i < arr.length; i++) if (arr[i] < m) m = arr[i];
  return m;
}

export function max(arr: number[]): number {
  let m = -Infinity;
  for (let i = 0; i < arr.length; i++) if (arr[i] > m) m = arr[i];
  return m;
}

/** Pearson correlation coefficient */
export function corrcoef(a: number[], b: number[]): number {
  const n = a.length;
  const ma = mean(a);
  const mb = mean(b);
  let num = 0,
    da = 0,
    db = 0;
  for (let i = 0; i < n; i++) {
    const dx = a[i] - ma;
    const dy = b[i] - mb;
    num += dx * dy;
    da += dx * dx;
    db += dy * dy;
  }
  const denom = Math.sqrt(da * db);
  return denom === 0 ? 0 : num / denom;
}

/** Return unique values in an array */
export function unique<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

/** Argmax */
export function argmax(arr: number[]): number {
  let best = 0;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > arr[best]) best = i;
  }
  return best;
}

// ── Activation functions ────────────────────────────────────────────────────

export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-clamp(x, -500, 500)));
}

export function relu(x: number): number {
  return x > 0 ? x : 0;
}

export function tanh(x: number): number {
  return Math.tanh(x);
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

// ── Distance ────────────────────────────────────────────────────────────────

export function euclideanDistance(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
}

// ── Weighted linear regression (for SHAP/LIME) ─────────────────────────────

/**
 * Weighted least squares: solve (X^T W X) β = X^T W y
 * X: (n × p), y: (n), weights: (n)
 * Returns β (p)
 */
export function weightedLinearRegression(
  X: number[][],
  y: number[],
  weights: number[]
): number[] {
  const n = X.length;
  const p = X[0].length;

  // X^T W X
  const XtWX = new Array(p * p).fill(0);
  // X^T W y
  const XtWy = new Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    const w = weights[i];
    for (let j = 0; j < p; j++) {
      XtWy[j] += X[i][j] * w * y[i];
      for (let k = 0; k < p; k++) {
        XtWX[j * p + k] += X[i][j] * w * X[i][k];
      }
    }
  }

  // Add ridge regularization for numerical stability
  for (let j = 0; j < p; j++) {
    XtWX[j * p + j] += 1e-6;
  }

  // Solve via Gaussian elimination
  return solveLinearSystem(XtWX, XtWy, p);
}

/** Solve Ax = b via Gaussian elimination with partial pivoting */
export function solveLinearSystem(
  A: number[],
  b: number[],
  n: number
): number[] {
  // Create augmented matrix
  const aug = new Array(n * (n + 1));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      aug[i * (n + 1) + j] = A[i * n + j];
    }
    aug[i * (n + 1) + n] = b[i];
  }

  // Forward elimination with partial pivoting
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(aug[col * (n + 1) + col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(aug[row * (n + 1) + col]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = row;
      }
    }
    // Swap rows
    if (maxRow !== col) {
      for (let j = 0; j <= n; j++) {
        const tmp = aug[col * (n + 1) + j];
        aug[col * (n + 1) + j] = aug[maxRow * (n + 1) + j];
        aug[maxRow * (n + 1) + j] = tmp;
      }
    }

    const pivot = aug[col * (n + 1) + col];
    if (Math.abs(pivot) < 1e-12) continue;

    for (let row = col + 1; row < n; row++) {
      const factor = aug[row * (n + 1) + col] / pivot;
      for (let j = col; j <= n; j++) {
        aug[row * (n + 1) + j] -= factor * aug[col * (n + 1) + j];
      }
    }
  }

  // Back substitution
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = aug[i * (n + 1) + n];
    for (let j = i + 1; j < n; j++) {
      sum -= aug[i * (n + 1) + j] * x[j];
    }
    const diag = aug[i * (n + 1) + i];
    x[i] = Math.abs(diag) < 1e-12 ? 0 : sum / diag;
  }

  return x;
}
