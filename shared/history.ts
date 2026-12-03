import type { CaseKind, RunSummary } from "./types";

export interface HistoryFilters {
  query: string;
  status: "all" | RunSummary["status"];
  kind: "all" | CaseKind;
  order: "newest" | "oldest";
}

export function filterHistory(items: RunSummary[], filters: HistoryFilters): RunSummary[] {
  const query = filters.query.trim().toLocaleLowerCase();
  return items.filter((item) =>
    (filters.status === "all" || item.status === filters.status)
    && (filters.kind === "all" || item.cases.some((testCase) => testCase.kind === filters.kind))
    && (!query || [item.id, ...item.caseTitles, ...item.modelNames].join("\n").toLocaleLowerCase().includes(query)),
  ).sort((a, b) => {
    const comparison = a.createdAt.localeCompare(b.createdAt);
    return filters.order === "oldest" ? comparison : -comparison;
  });
}
