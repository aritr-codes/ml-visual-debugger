/**
 * Feature transforms: log, sqrt, polynomial, and 2D feature engineering.
 */

/** Apply log1p transform to a column */
export function logTransform(values: number[]): number[] {
  return values.map((v) => Math.log1p(Math.abs(v)) * Math.sign(v));
}

/** Apply sqrt transform to a column */
export function sqrtTransform(values: number[]): number[] {
  return values.map((v) => Math.sqrt(Math.abs(v)) * Math.sign(v));
}

/** Generate polynomial features for a matrix (degree 2) */
export function polynomialFeatures(
  X: number[][],
  featureNames: string[]
): { X: number[][]; featureNames: string[] } {
  const nSamples = X.length;
  const nFeatures = featureNames.length;
  const newX: number[][] = [];
  const newNames: string[] = [...featureNames];

  // Add squared terms and interaction terms
  for (let i = 0; i < nFeatures; i++) {
    newNames.push(`${featureNames[i]}²`);
  }
  for (let i = 0; i < nFeatures; i++) {
    for (let j = i + 1; j < nFeatures; j++) {
      newNames.push(`${featureNames[i]}×${featureNames[j]}`);
    }
  }

  for (let s = 0; s < nSamples; s++) {
    const row = [...X[s]];
    // Squared
    for (let i = 0; i < nFeatures; i++) {
      row.push(X[s][i] * X[s][i]);
    }
    // Interactions
    for (let i = 0; i < nFeatures; i++) {
      for (let j = i + 1; j < nFeatures; j++) {
        row.push(X[s][i] * X[s][j]);
      }
    }
    newX.push(row);
  }

  return { X: newX, featureNames: newNames };
}

/**
 * 2D feature engineering (for Playground mode).
 * Given [x, y] coordinates, produce extended features:
 * x, y, x², y², xy, sin(x), sin(y)
 */
export function playground2DFeatures(
  X: number[][]
): { X: number[][]; featureNames: string[] } {
  const featureNames = ["x", "y", "x²", "y²", "xy", "sin(x)", "sin(y)"];
  const newX = X.map(([x, y]) => [
    x,
    y,
    x * x,
    y * y,
    x * y,
    Math.sin(x),
    Math.sin(y),
  ]);
  return { X: newX, featureNames };
}
