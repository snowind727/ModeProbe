import type { InferenceEngine } from "@shared/types";
import { INFERENCE_ENGINES } from "@shared/constants";

const ENGINE_CLASS: Record<InferenceEngine, string> = {
  "llama.cpp": "bg-amber-500/15 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200",
  mlx: "bg-sky-500/15 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200",
  strata: "bg-violet-500/15 text-violet-800 dark:bg-violet-400/15 dark:text-violet-200",
  splash: "bg-teal-500/15 text-teal-800 dark:bg-teal-400/15 dark:text-teal-200",
};

export function EngineTag({ engine }: { engine?: InferenceEngine }) {
  if (!engine || !ENGINE_CLASS[engine]) return null;
  const label = INFERENCE_ENGINES.find((item) => item.id === engine)?.label ?? engine;
  return (
    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${ENGINE_CLASS[engine]}`}>
      {label}
    </span>
  );
}
