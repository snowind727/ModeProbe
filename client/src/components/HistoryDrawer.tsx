import type { RunSummary } from "@shared/types";
import { Check, History, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api/client";

interface Props {
  open: boolean;
  onClose: () => void;
  onReplay: (id: string) => void;
}

function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function HistoryDrawer({ open, onClose, onReplay }: Props) {
  const [items, setItems] = useState<RunSummary[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setSelected(new Set());
      setConfirmClear(false);
      return;
    }
    setError("");
    api.runs().then(setItems).catch((err: Error) => setError(err.message));
  }, [open]);

  const allSelected = items.length > 0 && items.every((item) => selected.has(item.id));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(items.map((item) => item.id)));
  }

  async function removeOne(id: string) {
    setError("");
    try {
      await api.deleteRun(id);
      setItems((prev) => prev.filter((row) => row.id !== id));
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败");
    }
  }

  async function removeSelected() {
    const ids = [...selected];
    if (ids.length === 0 || busy) return;
    setBusy(true);
    setError("");
    try {
      await api.deleteRuns(ids);
      const drop = new Set(ids);
      setItems((prev) => prev.filter((row) => !drop.has(row.id)));
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  async function clearAll() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api.clearRuns();
      setItems([]);
      setSelected(new Set());
      setConfirmClear(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "清空失败");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30 backdrop-blur-[2px] dark:bg-black/60" onClick={onClose}>
      <aside className="flex h-full w-full max-w-sm flex-col border-l border-line bg-sidebar shadow-popover" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div className="flex items-center gap-2 text-sm font-medium text-fg-strong">
            <History size={15} className="text-accent" />
            历史记录
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-fg-muted transition-colors hover:bg-surface hover:text-fg-strong dark:hover:bg-white/[0.06]">
            <X size={15} />
          </button>
        </div>
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-4 py-2 text-xs">
            <button type="button" onClick={toggleAll} className="rounded-md px-2 py-1 text-fg transition-colors hover:bg-surface hover:text-fg-strong dark:hover:bg-white/[0.06]">
              {allSelected ? "取消全选" : "全选"}
            </button>
            <button
              type="button"
              disabled={selected.size === 0 || busy}
              onClick={removeSelected}
              className="rounded-md px-2 py-1 text-rose-600 transition-colors enabled:hover:bg-rose-500/10 disabled:opacity-40 dark:text-rose-300"
            >
              删除所选{selected.size > 0 ? ` (${selected.size})` : ""}
            </button>
            <div className="ml-auto">
              {confirmClear ? (
                <span className="flex items-center gap-1">
                  <button type="button" disabled={busy} onClick={clearAll} className="rounded-md bg-rose-500/15 px-2 py-1 text-rose-700 transition-colors hover:bg-rose-500/25 dark:text-rose-200">
                    确认清空
                  </button>
                  <button type="button" onClick={() => setConfirmClear(false)} className="rounded-md px-2 py-1 text-fg-muted transition-colors hover:text-fg-strong">
                    取消
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmClear(true)} className="rounded-md px-2 py-1 text-fg-muted transition-colors hover:bg-surface hover:text-rose-600 dark:hover:bg-white/[0.06] dark:hover:text-rose-200">
                  清空
                </button>
              )}
            </div>
          </div>
        )}
        <div className="flex-1 space-y-2 overflow-auto p-4">
          {error && <p className="text-sm text-rose-600 dark:text-rose-300">{error}</p>}
          {!error && items.length === 0 && <p className="py-12 text-center text-sm text-fg-faint">暂无记录</p>}
          {items.map((item) => {
            const checked = selected.has(item.id);
            return (
              <div key={item.id} className={`group rounded-xl border bg-panel px-3.5 py-3 transition-colors hover:border-fg-faint/60 ${checked ? "border-accent/50" : "border-line"}`}>
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    aria-label="选择这条记录"
                    onClick={() => toggle(item.id)}
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${checked ? "border-accent bg-accent text-accent-fg" : "border-line bg-ink text-transparent hover:border-fg-faint"}`}
                  >
                    <Check size={11} strokeWidth={3} />
                  </button>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onReplay(item.id)}>
                    <div className="truncate text-sm font-medium text-fg-strong">{item.caseTitles.join(" · ") || "未命名用例"}</div>
                    <div className="mt-1 truncate text-xs text-fg-muted">{item.modelNames.join(" / ")}</div>
                  </button>
                  <button
                    type="button"
                    aria-label="删除这条记录"
                    className="rounded-md p-1 text-fg-faint opacity-0 transition-opacity hover:bg-rose-500/10 hover:text-rose-600 group-hover:opacity-100 dark:hover:text-rose-300"
                    onClick={() => removeOne(item.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <div className="mt-2.5 flex items-center gap-2 text-[11px] tabular-nums text-fg-faint">
                  <span>{when(item.createdAt)}</span>
                  <span>·</span>
                  <span>{item.executionMode === "manual" ? "手动" : item.executionMode === "sequential" ? "串行" : "并发"}</span>
                  {item.repeatCount === 3 && (
                    <>
                      <span>·</span>
                      <span>3 次</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
