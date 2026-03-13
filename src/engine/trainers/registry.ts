import type { Trainer } from "./base.ts";
import type { TaskType } from "../types.ts";
import { LinearRegressionSGD, LogisticRegressionSGD } from "./sgd.ts";
import { LinearSVM } from "./svm.ts";
import { DecisionTreeClassifier, DecisionTreeRegressor } from "./tree.ts";
import { RandomForestClassifier, RandomForestRegressor } from "./forest.ts";
import { GradientBoostingClassifier, GradientBoostingRegressor } from "./boosting.ts";
import { KNNClassifier, KNNRegressor } from "./knn.ts";
import { MLPClassifier, MLPRegressor } from "./mlp.ts";

/** All registered trainers */
const ALL_TRAINERS: Trainer[] = [
  new LogisticRegressionSGD(),
  new LinearRegressionSGD(),
  new LinearSVM(),
  new DecisionTreeClassifier(),
  new DecisionTreeRegressor(),
  new RandomForestClassifier(),
  new RandomForestRegressor(),
  new GradientBoostingClassifier(),
  new GradientBoostingRegressor(),
  new KNNClassifier(),
  new KNNRegressor(),
  new MLPClassifier(),
  new MLPRegressor(),
];

/** Get a trainer by key */
export function getTrainer(key: string): Trainer | undefined {
  return ALL_TRAINERS.find((t) => t.key === key);
}

/** Get all trainers for a given task type */
export function getTrainersForTask(taskType: TaskType): Trainer[] {
  return ALL_TRAINERS.filter((t) => t.taskTypes.includes(taskType));
}

/** Get all available algorithm keys with names */
export function getAvailableAlgorithms(): { key: string; name: string; taskTypes: TaskType[] }[] {
  return ALL_TRAINERS.map((t) => ({
    key: t.key,
    name: t.name,
    taskTypes: t.taskTypes,
  }));
}
