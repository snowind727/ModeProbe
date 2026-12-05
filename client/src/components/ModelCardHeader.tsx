import type { CaseModelRunResult, InferenceEngine, ReasoningLevel } from "@shared/types";
import { Play, RotateCcw, Square, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EngineTag } from "./EngineTag";

export interface CardReasoning {
  effort: string;
  levels: ReasoningLevel[];
}

interface Props {
  cell: Pick<CaseModelRunResult, "modelName" | "status"> & { attempt?: number; repeatCount?: number };
  engine?: InferenceEngine;
  statusLabel?: string;
  liveColor?: string;
  runLabel?: "运行" | "重试" | "重跑";
  reasoning?: CardReasoning;
  onRun?: (effort?: string) => void;
  onStop?: () => void;
  runDisabled?: boolean;
}

const STATUS_TEXT: Record<CaseModelRunResult["status"], string> = {
  pending: "等待",
  warming_up: "预热中",
  running: "生成中",
  completed: "完成",
  error: "失败",
  aborted: "已停止",
};

function ModelName({ name }: { name: string }) {
  const containerRef = useRef<HTMLHeadingElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const text = textRef.current;
    if (!container || !text) return;
    let disposed = false;

    const fit = () => {
      if (disposed || !container.clientWidth) return;
      text.style.fontSize = "14px";
      const naturalWidth = text.getBoundingClientRect().width;
      const size = naturalWidth > container.clientWidth
        ? Math.max(10, Math.floor(14 * container.clientWidth / naturalWidth * 100) / 100)
        : 14;
      text.style.fontSize = `${size}px`;
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    void document.fonts.ready.then(fit);
    return () => {
      disposed = true;
      observer.disconnect();
    };
  }, [name]);

  return (
    <h3 ref={containerRef} className="min-w-0 truncate text-sm font-semibold leading-5 text-fg-strong" title={name}>
      <span ref={textRef}>{name}</span>
    </h3>
  );
}

export function ModelCardHeader({ cell, engine, statusLabel, liveColor, runLabel, reasoning, onRun, onStop, runDisabled }: Props) {
  const live = cell.status === "running" || cell.status === "warming_up";
  const actionLabel = runLabel ?? (cell.status === "pending" ? "运行" : cell.status === "error" ? "重试" : "重跑");
  const rerunReasoning = actionLabel === "运行" ? undefined : reasoning;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedEffort, setSelectedEffort] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const runButtonRef = useRef<HTMLButtonElement>(null);
  const dialogTitleId = useId();
  const effortSelectId = useId();

  useEffect(() => {
    if (!dialogOpen) return;
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      runButtonRef.current?.focus();
    };
  }, [dialogOpen]);

  return (
    <>
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line/80 px-3 dark:border-white/[0.06]">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <span
          role="img"
          aria-label={statusLabel ?? STATUS_TEXT[cell.status]}
          title={statusLabel ?? STATUS_TEXT[cell.status]}
          style={liveColor && cell.status === "running" ? { backgroundColor: liveColor } : undefined}
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
            cell.status === "warming_up"
              ? "dot-live bg-amber-500 dark:bg-amber-400"
              : live
                ? "dot-live bg-accent"
                : cell.status === "completed"
                  ? "bg-emerald-500 dark:bg-emerald-400"
                  : cell.status === "error"
                    ? "bg-rose-500 dark:bg-rose-400"
                    : "bg-fg-faint"
          }`}
        />
        <ModelName name={cell.modelName} />
        <EngineTag engine={engine} />
      </div>
      <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
        {cell.attempt && cell.repeatCount && cell.repeatCount > 1 ? (
          <span className="font-mono text-[11px] text-fg-faint">{cell.attempt}/{cell.repeatCount}</span>
        ) : null}
        {live && onStop ? (
          <button
            type="button"
            data-export-ignore="true"
            onClick={onStop}
            aria-label="停止生成"
            title="停止生成"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500 text-white transition-colors hover:bg-rose-400"
          >
            <Square size={12} />
          </button>
        ) : onRun ? (
          <button
            ref={runButtonRef}
            type="button"
            data-export-ignore="true"
            disabled={runDisabled}
            onClick={() => {
              if (rerunReasoning) {
                setSelectedEffort(rerunReasoning.effort);
                setDialogOpen(true);
              } else {
                onRun();
              }
            }}
            aria-label={actionLabel}
            title={rerunReasoning ? "修改思考档位并重跑此卡片" : actionLabel}
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              actionLabel === "运行"
                ? "bg-accent text-accent-fg hover:bg-accent-hover"
                : "border border-line bg-surface/70 text-fg hover:border-fg-faint hover:text-fg-strong"
            }`}
          >
            {actionLabel === "运行" ? <Play size={11} /> : <RotateCcw size={11} />}
          </button>
        ) : null}
      </div>
    </header>
    {dialogOpen && rerunReasoning && createPortal(
      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        onClose={() => setDialogOpen(false)}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) setDialogOpen(false);
        }}
        className="m-auto w-[calc(100%_-_2rem)] max-w-sm rounded-2xl border border-line bg-popover p-5 text-fg shadow-popover backdrop:bg-slate-900/45 backdrop:backdrop-blur-sm dark:backdrop:bg-black/65"
      >
        <form onSubmit={(event) => {
          event.preventDefault();
          if (runDisabled || live) return;
          setDialogOpen(false);
          onRun?.(selectedEffort);
        }}>
          <div className="flex items-center justify-between gap-3">
            <h4 id={dialogTitleId} className="text-sm font-semibold text-fg-strong">重跑此卡片</h4>
            <button type="button" aria-label="关闭" onClick={() => setDialogOpen(false)} className="rounded-lg p-1 text-fg-muted hover:bg-surface">
              <X size={16} />
            </button>
          </div>
          <p className="mt-2 break-words text-xs leading-5 text-fg-muted">{cell.modelName}</p>
          <label htmlFor={effortSelectId} className="mb-2 mt-4 block text-xs font-medium text-fg-strong">思考档位</label>
          <select id={effortSelectId} autoFocus value={selectedEffort} onChange={(event) => setSelectedEffort(event.target.value)} className="w-full rounded-lg border border-line bg-panel px-3 py-2 text-sm text-fg-strong">
            <option value="">默认</option>
            {rerunReasoning.levels.map((item) => (
              <option key={item.level} value={item.level}>{item.level === "off" ? "关闭思考" : item.level}</option>
            ))}
          </select>
          <p className="mt-2 text-xs text-fg-muted">仅更新这张卡片，其他卡片保留原结果。</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setDialogOpen(false)} className="rounded-lg border border-line px-3 py-2 text-xs hover:bg-surface">取消</button>
            <button type="submit" disabled={runDisabled || live} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-40">
              <RotateCcw size={12} />重跑此卡片
            </button>
          </div>
        </form>
      </dialog>,
      document.body,
    )}
    </>
  );
}
