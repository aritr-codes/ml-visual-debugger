import type {
  TaskType,
  TrainingSnapshot,
  TrainingResult,
  TrainedModel,
  HyperparamSpec,
  ProgressCallback,
} from "../types.ts";
import type { Trainer } from "./base.ts";
import { buildTrainingResult } from "./base.ts";
import { createRng, randn, mean, sigmoid as sigmoidFn, clamp } from "../math.ts";

// ── Activation functions with derivatives ────────────────────────────────────

interface Activation {
  fn: (x: number) => number;
  der: (x: number) => number;
}

const ACTIVATIONS: Record<string, Activation> = {
  tanh: {
    fn: Math.tanh,
    der: (x: number) => { const t = Math.tanh(x); return 1 - t * t; },
  },
  relu: {
    fn: (x: number) => Math.max(0, x),
    der: (x: number) => x > 0 ? 1 : 0,
  },
  sigmoid: {
    fn: (x: number) => 1 / (1 + Math.exp(-clamp(x, -500, 500))),
    der: (x: number) => {
      const s = 1 / (1 + Math.exp(-clamp(x, -500, 500)));
      return s * (1 - s);
    },
  },
  linear: {
    fn: (x: number) => x,
    der: () => 1,
  },
};

// ── MLP Network ──────────────────────────────────────────────────────────────

/**
 * MLP network stored as weight matrices and bias vectors.
 * coefs[l] = weight matrix from layer l to l+1, shape (nIn × nOut), row-major
 * intercepts[l] = bias vector for layer l+1, length nOut
 */
interface MLPNetwork {
  coefs: Float64Array[];     // weight matrices
  intercepts: Float64Array[]; // bias vectors
  layerSizes: number[];       // [nInputs, hidden1, hidden2, ..., nOutputs]
  activation: string;
}

function initNetwork(
  layerSizes: number[],
  activation: string,
  rng: () => number
): MLPNetwork {
  const coefs: Float64Array[] = [];
  const intercepts: Float64Array[] = [];

  for (let l = 0; l < layerSizes.length - 1; l++) {
    const nIn = layerSizes[l];
    const nOut = layerSizes[l + 1];
    // Xavier initialization
    const scale = Math.sqrt(2.0 / (nIn + nOut));
    const w = new Float64Array(nIn * nOut);
    for (let i = 0; i < w.length; i++) {
      w[i] = randn(rng) * scale;
    }
    coefs.push(w);
    intercepts.push(new Float64Array(nOut)); // zero-initialized
  }

  return { coefs, intercepts, layerSizes, activation };
}

function cloneNetwork(net: MLPNetwork): MLPNetwork {
  return {
    coefs: net.coefs.map((c) => new Float64Array(c)),
    intercepts: net.intercepts.map((b) => new Float64Array(b)),
    layerSizes: [...net.layerSizes],
    activation: net.activation,
  };
}

// ── Forward pass ─────────────────────────────────────────────────────────────

interface ForwardResult {
  activations: Float64Array[];  // output of each layer (including input)
  preActivations: Float64Array[]; // z values before activation (layers 1+)
}

function forward(net: MLPNetwork, x: number[]): ForwardResult {
  const act = ACTIVATIONS[net.activation] ?? ACTIVATIONS.tanh;
  const nLayers = net.layerSizes.length;
  const activations: Float64Array[] = [new Float64Array(x)];
  const preActivations: Float64Array[] = [new Float64Array(0)]; // dummy for input

  for (let l = 0; l < nLayers - 1; l++) {
    const nIn = net.layerSizes[l];
    const nOut = net.layerSizes[l + 1];
    const isOutput = l === nLayers - 2;
    const prevAct = activations[l];
    const z = new Float64Array(nOut);
    const a = new Float64Array(nOut);

    for (let j = 0; j < nOut; j++) {
      let sum = net.intercepts[l][j];
      for (let i = 0; i < nIn; i++) {
        sum += prevAct[i] * net.coefs[l][i * nOut + j];
      }
      z[j] = sum;
      // Output layer uses linear (for regression) or is processed separately
      a[j] = isOutput ? sum : act.fn(sum);
    }

    preActivations.push(z);
    activations.push(a);
  }

  return { activations, preActivations };
}

/** Predict output for a single sample */
function predictSingle(net: MLPNetwork, x: number[]): number {
  const { activations } = forward(net, x);
  return activations[activations.length - 1][0];
}

/** Predict for batch */
function predictBatch(net: MLPNetwork, X: number[][]): number[] {
  return X.map((x) => predictSingle(net, x));
}

// ── Backward pass + weight update ────────────────────────────────────────────

function backpropAndUpdate(
  net: MLPNetwork,
  x: number[],
  target: number,
  lr: number,
  isClassification: boolean
): number {
  const act = ACTIVATIONS[net.activation] ?? ACTIVATIONS.tanh;
  const { activations, preActivations } = forward(net, x);
  const nLayers = net.layerSizes.length;

  // Compute output error
  const output = activations[nLayers - 1][0];
  let loss: number;
  let outputDelta: number;

  if (isClassification) {
    // Binary cross-entropy with sigmoid output
    const p = sigmoidFn(output);
    loss = -(target * Math.log(Math.max(p, 1e-15)) + (1 - target) * Math.log(Math.max(1 - p, 1e-15)));
    outputDelta = p - target; // derivative of BCE w.r.t. z
  } else {
    // MSE
    loss = 0.5 * (output - target) * (output - target);
    outputDelta = output - target;
  }

  // Deltas for each layer (excluding input)
  const deltas: Float64Array[] = new Array(nLayers);
  deltas[nLayers - 1] = new Float64Array([outputDelta]);

  // Backpropagate
  for (let l = nLayers - 2; l >= 1; l--) {
    const nCur = net.layerSizes[l];
    const nNext = net.layerSizes[l + 1];
    const delta = new Float64Array(nCur);

    for (let i = 0; i < nCur; i++) {
      let sum = 0;
      for (let j = 0; j < nNext; j++) {
        sum += net.coefs[l][i * nNext + j] * deltas[l + 1][j];
      }
      delta[i] = sum * act.der(preActivations[l][i]);
    }
    deltas[l] = delta;
  }

  // Update weights and biases
  for (let l = 0; l < nLayers - 1; l++) {
    const nIn = net.layerSizes[l];
    const nOut = net.layerSizes[l + 1];

    for (let j = 0; j < nOut; j++) {
      net.intercepts[l][j] -= lr * deltas[l + 1][j];
      for (let i = 0; i < nIn; i++) {
        net.coefs[l][i * nOut + j] -= lr * activations[l][i] * deltas[l + 1][j];
      }
    }
  }

  return loss;
}

// ── Mini-batch SGD epoch ─────────────────────────────────────────────────────

function trainEpoch(
  net: MLPNetwork,
  X: number[][],
  y: number[],
  lr: number,
  isClassification: boolean,
  rng: () => number
): number {
  const n = X.length;
  // Shuffle indices
  const indices = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  let totalLoss = 0;
  for (const idx of indices) {
    totalLoss += backpropAndUpdate(net, X[idx], y[idx], lr, isClassification);
  }
  return totalLoss / n;
}

// ── Extract per-neuron outputs for visualization ─────────────────────────────

export interface NeuronOutput {
  layerIdx: number;
  neuronIdx: number;
  grid: Float64Array; // resolution × resolution values
}

/**
 * Compute per-neuron activation grids for playground visualization.
 * Returns a grid of each hidden neuron's output over the 2D input space.
 */
export function computeNeuronGrids(
  net: MLPNetwork,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  resolution: number
): NeuronOutput[] {
  const act = ACTIVATIONS[net.activation] ?? ACTIVATIONS.tanh;
  const results: NeuronOutput[] = [];
  const nLayers = net.layerSizes.length;

  for (let iy = 0; iy < resolution; iy++) {
    for (let ix = 0; ix < resolution; ix++) {
      const gx = xMin + (ix / (resolution - 1)) * (xMax - xMin);
      const gy = yMax - (iy / (resolution - 1)) * (yMax - yMin);

      // Forward pass capturing all layer activations
      const input = [gx, gy];
      let prevAct = new Float64Array(input);

      for (let l = 0; l < nLayers - 1; l++) {
        const nIn = net.layerSizes[l];
        const nOut = net.layerSizes[l + 1];
        const isOutput = l === nLayers - 2;
        const curAct = new Float64Array(nOut);

        for (let j = 0; j < nOut; j++) {
          let sum = net.intercepts[l][j];
          for (let i = 0; i < nIn; i++) {
            sum += prevAct[i] * net.coefs[l][i * nOut + j];
          }
          curAct[j] = isOutput ? sum : act.fn(sum);
        }

        // Store hidden neuron outputs (skip input and output layers)
        if (!isOutput) {
          const gridIdx = iy * resolution + ix;
          for (let j = 0; j < nOut; j++) {
            if (gridIdx === 0) {
              // First pixel: create the NeuronOutput entry
              results.push({
                layerIdx: l + 1,
                neuronIdx: j,
                grid: new Float64Array(resolution * resolution),
              });
            }
            // Find the matching entry
            const entryIdx = results.findIndex(
              (r) => r.layerIdx === l + 1 && r.neuronIdx === j
            );
            if (entryIdx >= 0) {
              results[entryIdx].grid[gridIdx] = curAct[j];
            }
          }
        }

        prevAct = curAct;
      }
    }
  }

  return results;
}

/**
 * Extract weight info for network diagram visualization.
 */
export interface NetworkWeightInfo {
  layerSizes: number[];
  weights: { from: [number, number]; to: [number, number]; weight: number }[];
  biases: { layer: number; neuron: number; bias: number }[];
}

export function extractNetworkWeights(net: MLPNetwork): NetworkWeightInfo {
  const weights: NetworkWeightInfo["weights"] = [];
  const biases: NetworkWeightInfo["biases"] = [];

  for (let l = 0; l < net.coefs.length; l++) {
    const nIn = net.layerSizes[l];
    const nOut = net.layerSizes[l + 1];

    for (let j = 0; j < nOut; j++) {
      biases.push({ layer: l + 1, neuron: j, bias: net.intercepts[l][j] });
      for (let i = 0; i < nIn; i++) {
        weights.push({
          from: [l, i],
          to: [l + 1, j],
          weight: net.coefs[l][i * nOut + j],
        });
      }
    }
  }

  return { layerSizes: [...net.layerSizes], weights, biases };
}

// ── MLP Classification Trainer ───────────────────────────────────────────────

export class MLPClassifier implements Trainer {
  readonly name = "Neural Network (MLP)";
  readonly key = "mlp";
  readonly taskTypes: TaskType[] = ["classification"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      n_iterations: { value: 100, min: 10, max: 500, step: 10, description: "Training epochs" },
      learning_rate: { value: 0.03, min: 0.001, max: 1.0, step: 0.001, description: "Learning rate" },
      hidden_layer_size: { value: 8, min: 2, max: 32, step: 1, description: "Neurons per hidden layer" },
      n_hidden_layers: { value: 2, min: 1, max: 4, step: 1, description: "Number of hidden layers" },
    };
  }

  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback,
    shouldStop?: () => boolean
  ): TrainingResult {
    const nEpochs = hyperparams.n_iterations ?? 100;
    const lr = hyperparams.learning_rate ?? 0.03;
    const hiddenSize = Math.round(hyperparams.hidden_layer_size ?? 8);
    const nHiddenLayers = Math.round(hyperparams.n_hidden_layers ?? 2);

    const nFeatures = XTrain[0].length;
    const classes = [...new Set(yTrain)].sort((a, b) => a - b);
    const n = XTrain.length;

    // Map labels to 0/1 for binary
    const yBinary = yTrain.map((v) => (v === classes[1] ? 1 : 0));

    // Build network shape
    const layerSizes = [nFeatures];
    for (let i = 0; i < nHiddenLayers; i++) layerSizes.push(hiddenSize);
    layerSizes.push(1); // single output

    const rng = createRng("mlp-clf");
    const net = initNetwork(layerSizes, "tanh", rng);

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    for (let epoch = 1; epoch <= nEpochs; epoch++) {
      if (shouldStop?.()) break;
      trainEpoch(net, XTrain, yBinary, lr, true, rng);

      const shouldSnapshot = epoch % snapshotInterval === 0 || epoch === 1 || epoch === nEpochs;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        const netCopy = cloneNetwork(net);
        const currentClasses = [...classes];

        const predict = (X: number[][]) =>
          X.map((x) => {
            const out = predictSingle(netCopy, x);
            return sigmoidFn(out) >= 0.5 ? currentClasses[1] : currentClasses[0];
          });

        const predictProba = (X: number[][]) =>
          X.map((x) => {
            const p = sigmoidFn(predictSingle(netCopy, x));
            return [1 - p, p];
          });

        const preds = predict(XTrain);
        let correct = 0;
        for (let i = 0; i < n; i++) if (preds[i] === yTrain[i]) correct++;
        const accuracy = correct / n;

        let logLoss = 0;
        for (let i = 0; i < n; i++) {
          const p = sigmoidFn(predictSingle(netCopy, XTrain[i]));
          const pClipped = Math.max(1e-15, Math.min(1 - 1e-15, p));
          logLoss += -(yBinary[i] * Math.log(pClipped) + (1 - yBinary[i]) * Math.log(1 - pClipped));
        }
        logLoss /= n;

        snapshot = {
          iteration: epoch,
          parameters: { model: { predict, predictProba }, network: extractNetworkWeights(netCopy) },
          metrics: { accuracy, loss: logLoss },
          metadata: { epoch, layers: layerSizes.join("-") },
        };
        snapshots.push(snapshot);
      }

      onProgress?.(epoch, nEpochs, snapshot);
    }

    const finalNet = cloneNetwork(net);
    const finalClasses = [...classes];
    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "classification",
      predict: (X: number[][]) =>
        X.map((x) => sigmoidFn(predictSingle(finalNet, x)) >= 0.5 ? finalClasses[1] : finalClasses[0]),
      predictProba: (X: number[][]) =>
        X.map((x) => {
          const p = sigmoidFn(predictSingle(finalNet, x));
          return [1 - p, p];
        }),
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "classification", hyperparams);
  }
}

// ── MLP Regression Trainer ───────────────────────────────────────────────────

export class MLPRegressor implements Trainer {
  readonly name = "Neural Network (MLP Regression)";
  readonly key = "mlp_reg";
  readonly taskTypes: TaskType[] = ["regression"];

  getDefaultHyperparams(): Record<string, HyperparamSpec> {
    return {
      n_iterations: { value: 100, min: 10, max: 500, step: 10, description: "Training epochs" },
      learning_rate: { value: 0.01, min: 0.001, max: 1.0, step: 0.001, description: "Learning rate" },
      hidden_layer_size: { value: 8, min: 2, max: 32, step: 1, description: "Neurons per hidden layer" },
      n_hidden_layers: { value: 2, min: 1, max: 4, step: 1, description: "Number of hidden layers" },
    };
  }

  trainWithSnapshots(
    XTrain: number[][],
    yTrain: number[],
    hyperparams: Record<string, number>,
    snapshotInterval: number,
    onProgress?: ProgressCallback,
    shouldStop?: () => boolean
  ): TrainingResult {
    const nEpochs = hyperparams.n_iterations ?? 100;
    const lr = hyperparams.learning_rate ?? 0.01;
    const hiddenSize = Math.round(hyperparams.hidden_layer_size ?? 8);
    const nHiddenLayers = Math.round(hyperparams.n_hidden_layers ?? 2);

    const nFeatures = XTrain[0].length;
    const n = XTrain.length;
    const yMean = mean(yTrain);

    const layerSizes = [nFeatures];
    for (let i = 0; i < nHiddenLayers; i++) layerSizes.push(hiddenSize);
    layerSizes.push(1);

    const rng = createRng("mlp-reg");
    const net = initNetwork(layerSizes, "tanh", rng);

    const snapshots: TrainingSnapshot[] = [];
    const startTime = performance.now();

    for (let epoch = 1; epoch <= nEpochs; epoch++) {
      if (shouldStop?.()) break;
      trainEpoch(net, XTrain, yTrain, lr, false, rng);

      const shouldSnapshot = epoch % snapshotInterval === 0 || epoch === 1 || epoch === nEpochs;
      let snapshot: TrainingSnapshot | undefined;

      if (shouldSnapshot) {
        const netCopy = cloneNetwork(net);

        const predict = (X: number[][]) => predictBatch(netCopy, X);

        const preds = predict(XTrain);
        let mse = 0;
        let ssRes = 0;
        let ssTot = 0;
        for (let i = 0; i < n; i++) {
          const err = preds[i] - yTrain[i];
          mse += err * err;
          ssRes += err * err;
          ssTot += (yTrain[i] - yMean) ** 2;
        }
        mse /= n;
        const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot;

        snapshot = {
          iteration: epoch,
          parameters: { model: { predict }, network: extractNetworkWeights(netCopy) },
          metrics: { loss: mse, r2 },
          metadata: { epoch, layers: layerSizes.join("-") },
        };
        snapshots.push(snapshot);
      }

      onProgress?.(epoch, nEpochs, snapshot);
    }

    const finalNet = cloneNetwork(net);
    const finalModel: TrainedModel = {
      algorithm: this.key,
      taskType: "regression",
      predict: (X: number[][]) => predictBatch(finalNet, X),
    };

    return buildTrainingResult(finalModel, snapshots, startTime, this.key, "regression", hyperparams);
  }
}

// ── Playground MLP Engine (for interactive mode) ─────────────────────────────

/**
 * A standalone MLP engine for the playground mode.
 * Supports step-by-step training and live visualization.
 */
export class PlaygroundMLP {
  net: MLPNetwork;
  private rng: () => number;
  private isClassification: boolean;
  epoch = 0;

  constructor(
    layerSizes: number[],
    activation: string,
    isClassification: boolean,
    seed: string = "playground"
  ) {
    this.rng = createRng(seed);
    this.net = initNetwork(layerSizes, activation, this.rng);
    this.isClassification = isClassification;
  }

  /** Run one epoch of training. Returns average loss. */
  step(X: number[][], y: number[], lr: number): number {
    this.epoch++;
    return trainEpoch(this.net, X, y, lr, this.isClassification, this.rng);
  }

  /** Predict for batch */
  predict(X: number[][]): number[] {
    if (this.isClassification) {
      return X.map((x) => (sigmoidFn(predictSingle(this.net, x)) >= 0.5 ? 1 : 0));
    }
    return predictBatch(this.net, X);
  }

  /** Get network weights for visualization */
  getWeights(): NetworkWeightInfo {
    return extractNetworkWeights(this.net);
  }

  /** Compute per-neuron grids */
  getNeuronGrids(
    xMin: number, xMax: number, yMin: number, yMax: number, resolution: number
  ): NeuronOutput[] {
    return computeNeuronGrids(this.net, xMin, xMax, yMin, yMax, resolution);
  }

  /** Compute output heatmap grid */
  getOutputGrid(
    xMin: number, xMax: number, yMin: number, yMax: number, resolution: number
  ): Float64Array {
    const grid = new Float64Array(resolution * resolution);
    for (let iy = 0; iy < resolution; iy++) {
      for (let ix = 0; ix < resolution; ix++) {
        const gx = xMin + (ix / (resolution - 1)) * (xMax - xMin);
        const gy = yMax - (iy / (resolution - 1)) * (yMax - yMin);
        const out = predictSingle(this.net, [gx, gy]);
        grid[iy * resolution + ix] = this.isClassification
          ? sigmoidFn(out) * 2 - 1  // map [0,1] → [-1,1]
          : out;
      }
    }
    return grid;
  }
}
