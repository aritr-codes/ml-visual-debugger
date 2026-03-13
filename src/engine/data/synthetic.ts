import { createRng, randn } from "../math.ts";
import type { Dataset, SyntheticDatasetConfig } from "../types.ts";

/**
 * Generate 2D synthetic datasets for classification and regression.
 * Matches playground-master/src/dataset.ts patterns.
 */

export function generateSyntheticDataset(config: SyntheticDatasetConfig): Dataset {
  const generators: Record<string, () => Dataset> = {
    circle: () => generateCircle(config),
    xor: () => generateXor(config),
    spiral: () => generateSpiral(config),
    gaussian: () => generateGaussian(config),
    "reg-plane": () => generateRegPlane(config),
    "reg-gaussian": () => generateRegGaussian(config),
  };
  return generators[config.type]();
}

function generateCircle(config: SyntheticDatasetConfig): Dataset {
  const { numSamples, noise, seed } = config;
  const rng = createRng(seed);
  const features: number[][] = [];
  const labels: number[] = [];

  for (let i = 0; i < numSamples; i++) {
    const r = i < numSamples / 2 ? 0 : 1;
    const radius = r === 0 ? rng() * 0.5 : 0.7 + rng() * 0.3;
    const angle = rng() * 2 * Math.PI;
    const x = radius * Math.cos(angle) + randn(rng) * noise;
    const y = radius * Math.sin(angle) + randn(rng) * noise;
    features.push([x, y]);
    labels.push(r);
  }

  return { features, labels, featureNames: ["x", "y"], labelName: "class" };
}

function generateXor(config: SyntheticDatasetConfig): Dataset {
  const { numSamples, noise, seed } = config;
  const rng = createRng(seed);
  const features: number[][] = [];
  const labels: number[] = [];

  for (let i = 0; i < numSamples; i++) {
    const x = rng() * 2 - 1;
    const y = rng() * 2 - 1;
    const label = (x * y >= 0) ? 1 : 0;
    features.push([x + randn(rng) * noise, y + randn(rng) * noise]);
    labels.push(label);
  }

  return { features, labels, featureNames: ["x", "y"], labelName: "class" };
}

function generateSpiral(config: SyntheticDatasetConfig): Dataset {
  const { numSamples, noise, seed } = config;
  const rng = createRng(seed);
  const features: number[][] = [];
  const labels: number[] = [];
  const half = Math.floor(numSamples / 2);

  for (let cls = 0; cls < 2; cls++) {
    for (let i = 0; i < half; i++) {
      const r = (i / half) * 1.0;
      const t = (cls * Math.PI) + (i / half) * 1.75 * Math.PI;
      const x = r * Math.sin(t) + randn(rng) * noise;
      const y = r * Math.cos(t) + randn(rng) * noise;
      features.push([x, y]);
      labels.push(cls);
    }
  }

  return { features, labels, featureNames: ["x", "y"], labelName: "class" };
}

function generateGaussian(config: SyntheticDatasetConfig): Dataset {
  const { numSamples, noise, seed } = config;
  const rng = createRng(seed);
  const features: number[][] = [];
  const labels: number[] = [];
  const half = Math.floor(numSamples / 2);

  // Two Gaussian clusters
  const centers = [[-0.5, -0.5], [0.5, 0.5]];
  for (let cls = 0; cls < 2; cls++) {
    for (let i = 0; i < half; i++) {
      const x = centers[cls][0] + randn(rng) * (0.3 + noise);
      const y = centers[cls][1] + randn(rng) * (0.3 + noise);
      features.push([x, y]);
      labels.push(cls);
    }
  }

  return { features, labels, featureNames: ["x", "y"], labelName: "class" };
}

function generateRegPlane(config: SyntheticDatasetConfig): Dataset {
  const { numSamples, noise, seed } = config;
  const rng = createRng(seed);
  const features: number[][] = [];
  const labels: number[] = [];

  for (let i = 0; i < numSamples; i++) {
    const x = rng() * 2 - 1;
    const y = rng() * 2 - 1;
    const z = 0.5 * x + 0.3 * y + randn(rng) * noise;
    features.push([x, y]);
    labels.push(z);
  }

  return { features, labels, featureNames: ["x", "y"], labelName: "target" };
}

function generateRegGaussian(config: SyntheticDatasetConfig): Dataset {
  const { numSamples, noise, seed } = config;
  const rng = createRng(seed);
  const features: number[][] = [];
  const labels: number[] = [];

  for (let i = 0; i < numSamples; i++) {
    const x = rng() * 2 - 1;
    const y = rng() * 2 - 1;
    const z = Math.exp(-(x * x + y * y) / 0.5) + randn(rng) * noise;
    features.push([x, y]);
    labels.push(z);
  }

  return { features, labels, featureNames: ["x", "y"], labelName: "target" };
}

/** Get human-readable name for dataset type */
export function getDatasetLabel(type: SyntheticDatasetConfig["type"]): string {
  const labels: Record<string, string> = {
    circle: "Circle",
    xor: "XOR",
    spiral: "Spiral",
    gaussian: "Gaussian",
    "reg-plane": "Plane (Regression)",
    "reg-gaussian": "Gaussian (Regression)",
  };
  return labels[type] ?? type;
}

/** Is this a classification dataset? */
export function isClassificationDataset(type: SyntheticDatasetConfig["type"]): boolean {
  return !type.startsWith("reg-");
}
