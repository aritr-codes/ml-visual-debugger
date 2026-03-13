import { useEffect, useMemo } from "react";
import { useDatasetStore } from "../../store/dataset-store.ts";
import { useTrainingStore } from "../../store/training-store.ts";
import { getTrainersForTask, getTrainer } from "../../engine/trainers/registry.ts";
import { Select } from "../ui/Select.tsx";
import { Slider } from "../ui/Slider.tsx";

export function AlgorithmPicker() {
  const taskType = useDatasetStore((s) => s.taskType);
  const { selectedAlgorithm, hyperparams, setSelectedAlgorithm, setHyperparams } = useTrainingStore();

  const availableTrainers = useMemo(() => getTrainersForTask(taskType), [taskType]);

  // Set default algorithm when task type changes
  useEffect(() => {
    if (availableTrainers.length > 0 && !availableTrainers.find((t) => t.key === selectedAlgorithm)) {
      setSelectedAlgorithm(availableTrainers[0].key);
    }
  }, [availableTrainers, selectedAlgorithm, setSelectedAlgorithm]);

  // Get default hyperparams for selected algorithm
  const trainer = useMemo(() => getTrainer(selectedAlgorithm), [selectedAlgorithm]);
  const defaultParams = useMemo(() => trainer?.getDefaultHyperparams() ?? {}, [trainer]);

  // Initialize hyperparams with defaults when algorithm changes
  useEffect(() => {
    const initial: Record<string, number | string> = {};
    for (const [key, spec] of Object.entries(defaultParams)) {
      initial[key] = hyperparams[key] ?? spec.value;
    }
    setHyperparams(initial);
  }, [defaultParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleParamChange = (key: string, value: number) => {
    setHyperparams({ ...hyperparams, [key]: value });
  };

  return (
    <div className="space-y-5">
      {/* Algorithm selector */}
      <Select
        label="Algorithm"
        value={selectedAlgorithm}
        onChange={(e) => setSelectedAlgorithm(e.target.value)}
      >
        {availableTrainers.map((t) => (
          <option key={t.key} value={t.key}>
            {t.name}
          </option>
        ))}
      </Select>

      {/* Hyperparameters */}
      <div className="space-y-4">
        <h3 className="text-[10px] font-semibold text-text-dim uppercase tracking-widest">
          Hyperparameters
        </h3>
        {Object.entries(defaultParams).map(([key, spec]) => (
          <Slider
            key={key}
            label={spec.description}
            value={(hyperparams[key] as number) ?? spec.value}
            min={spec.min}
            max={spec.max}
            step={spec.step}
            onChange={(v) => handleParamChange(key, v)}
          />
        ))}
      </div>
    </div>
  );
}
