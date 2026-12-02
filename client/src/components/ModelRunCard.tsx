import type { CaseModelRunResult, InferenceEngine, VisualRenderMode } from "@shared/types";
import { Brain, Check, ChevronDown, Code2, Copy, Eye, Maximize2, MessageSquareText, Play, RotateCcw, Square, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { extractVisualCode, fmtMs } from "../lib/format";
import { EngineTag } from "./EngineTag";
import { MetricsGrid } from "./MetricsGrid";

interface Props {
  cell: CaseModelRunResult & { attempt?: number; repeatCount?: number; liveTtftMs?: number | null };
  isLocal?: boolean;
  engine?: InferenceEngine;
  compact?: boolean;
  renderMode?: VisualRenderMode;
  highlightTtft?: boolean;
  highlightDecode?: boolean;
  highlightPrefill?: boolean;
  onRun?: () => void;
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

export function ModelRunCard({
  cell,
  isLocal,
  engine,
  compact,
  renderMode,
  highlightTtft,
  highlightDecode,
  highlightPrefill,
  onRun,
  onStop,
  runDisabled,
}: Props) {
  const [viewMode, setViewMode] = useState<"preview" | "source">("preview");
  const [thinkOpen, setThinkOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const thinkRef = useRef<HTMLPreElement>(null);
  const stickBottomRef = useRef(true);
  const thinkLastTopRef = useRef(0);
  const answerRef = useRef<HTMLDivElement>(null);
  const answerStickRef = useRef(true);
  const answerLastTopRef = useRef(0);
  const metrics = cell.metrics;
  const live = cell.status === "running" || cell.status === "warming_up";

  const visualCode = useMemo(
    () => (renderMode ? extractVisualCode(cell.answerText, renderMode) : null),
    [cell.answerText, renderMode],
  );

  useEffect(() => {
    if (cell.status === "completed" && renderMode && visualCode) {
      setViewMode("preview");
      setThinkOpen(false);
    }
  }, [cell.status, renderMode, visualCode]);

  useEffect(() => {
    const el = thinkRef.current;
    if (!el || !live || !stickBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
    thinkLastTopRef.current = el.scrollTop;
  }, [cell.thinkingText, live]);

  useEffect(() => {
    if (!cell.thinkingText) {
      stickBottomRef.current = true;
      thinkLastTopRef.current = 0;
    }
  }, [cell.thinkingText]);

  useEffect(() => {
    const el = answerRef.current;
    if (!el || !live || !answerStickRef.current) return;
    el.scrollTop = el.scrollHeight;
    answerLastTopRef.current = el.scrollTop;
  }, [cell.answerText, live]);

  useEffect(() => {
    if (!cell.answerText) {
      answerStickRef.current = true;
      answerLastTopRef.current = 0;
    }
  }, [cell.answerText]);

  useEffect(() => {
    if (live) setThinkOpen(true);
  }, [live]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [expanded]);

  async function copyAnswer() {
    await navigator.clipboard.writeText(visualCode ?? cell.answerText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }

  return (
    <>
      <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-card">
        <header className="flex items-center justify-between gap-3 border-b border-line/80 px-4 py-3.5 dark:border-white/[0.06]">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                live
                  ? "dot-live bg-accent"
                  : cell.status === "completed"
                    ? "bg-emerald-500 dark:bg-emerald-400"
                    : cell.status === "error"
                      ? "bg-rose-500 dark:bg-rose-400"
                      : "bg-fg-faint"
              }`}
            />
            <h3 className="truncate text-sm font-semibold text-fg-strong">{cell.modelName}</h3>
            <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 text-[11px] text-fg-muted dark:bg-white/[0.05]">
              {isLocal ? "本地" : "云端"}
            </span>
            <EngineTag engine={engine} />
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {cell.attempt && cell.repeatCount && cell.repeatCount > 1 ? (
              <span className="font-mono text-[11px] text-fg-faint">{cell.attempt}/{cell.repeatCount}</span>
            ) : null}
            {live && onStop ? (
              <button
                type="button"
                data-export-ignore="true"
                onClick={onStop}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-rose-400"
              >
                <Square size={10} /> 停止
              </button>
            ) : onRun ? (
              <button
                type="button"
                data-export-ignore="true"
                disabled={runDisabled}
                onClick={onRun}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  cell.status === "pending"
                    ? "bg-accent text-accent-fg hover:bg-accent-hover"
                    : "border border-line bg-surface/70 text-fg hover:border-fg-faint hover:text-fg-strong"
                }`}
              >
                {cell.status === "pending" ? <Play size={11} /> : <RotateCcw size={11} />}
                {cell.status === "pending" ? "运行" : cell.status === "error" ? "重试" : "重跑"}
              </button>
            ) : null}
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${
                cell.status === "completed"
                  ? "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
                  : cell.status === "error"
                    ? "bg-rose-500/12 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                    : "bg-surface text-fg-muted dark:bg-white/[0.06]"
              }`}
            >
              {STATUS_TEXT[cell.status]}
            </span>
          </div>
        </header>

        {/* 醒目的 KPI 指标砖区域 */}
        <div className="bg-surface/30 p-3.5 dark:bg-black/15">
          <MetricsGrid
            metrics={metrics}
            liveTtftMs={cell.liveTtftMs}
            isLocal={isLocal}
            compact={compact}
            hotTtft={highlightTtft}
            hotDecode={highlightDecode}
            hotPrefill={highlightPrefill}
          />
          {cell.status === "warming_up" && (
            <p className="pt-2 text-xs text-amber-700 dark:text-amber-200/80">正在预热显存…</p>
          )}
          {cell.errorMessage && (
            <p className="pt-2 text-xs leading-5 text-rose-600 dark:text-rose-300">{cell.errorMessage}</p>
          )}
        </div>

        {/* 思考过程与正文/画面输出：独立圆角容器，清晰区分 */}
        <div className="flex flex-1 flex-col gap-3 border-t border-line/80 p-3.5 dark:border-white/[0.06]">
          {cell.thinkingText && (
            <div className="overflow-hidden rounded-xl border border-line/80 border-l-2 border-l-amber-400/75 bg-surface/60 dark:border-white/[0.08] dark:border-l-amber-400/60 dark:bg-black/25">
              <button
                type="button"
                onClick={() => setThinkOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-2 border-b border-line/60 bg-surface/80 px-3.5 py-2 text-left text-xs transition-colors hover:text-fg-strong dark:border-white/[0.06] dark:bg-white/[0.03]"
              >
                <span className="inline-flex items-center gap-2 font-medium text-fg-muted">
                  <Brain size={13} className="text-amber-500 dark:text-amber-300" />
                  <span>思考过程</span>
                  <span className="font-mono text-[11px] font-normal tabular-nums text-fg-faint">
                    {metrics?.thinkingMs != null ? fmtMs(metrics.thinkingMs) : ""}
                    {metrics?.thinkingTokens
                      ? `${metrics?.thinkingMs != null ? " · " : ""}${metrics.tokenCountSource === "estimated" ? "~" : ""}${metrics.thinkingTokens} tok`
                      : ""}
                  </span>
                </span>
                <ChevronDown size={14} className={`text-fg-faint transition-transform ${thinkOpen ? "" : "-rotate-90"}`} />
              </button>
              {thinkOpen && (
                <pre
                  ref={thinkRef}
                  onScroll={(event) => {
                    const el = event.currentTarget;
                    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
                    if (el.scrollTop < thinkLastTopRef.current - 2 && gap > 24) {
                      stickBottomRef.current = false;
                    } else if (gap < 32) {
                      stickBottomRef.current = true;
                    }
                    thinkLastTopRef.current = el.scrollTop;
                  }}
                  className="max-h-44 overflow-auto whitespace-pre-wrap px-3.5 py-3 font-mono text-xs leading-6 text-fg-muted"
                >
                  {cell.thinkingText}
                </pre>
              )}
            </div>
          )}

          <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-accent/25 bg-panel shadow-sm dark:border-accent/20 dark:bg-white/[0.03]">
            <div className="flex items-center justify-between gap-2 border-b border-line/70 bg-accent/[0.04] px-3.5 py-2 dark:border-white/[0.06] dark:bg-accent/[0.06]">
              <span className="inline-flex items-center gap-2 text-xs font-medium text-fg-strong">
                <MessageSquareText size={13} className="text-accent" />
                <span>{renderMode === "svg" ? "SVG 画布" : renderMode === "3d" ? "3D 交互预览" : renderMode === "html" ? "HTML 实时预览" : "正文输出"}</span>
              </span>
              <div className="flex items-center gap-1" data-export-ignore="true">
                {((renderMode && visualCode) || (!renderMode && cell.answerText)) && (
                  <button
                    type="button"
                    onClick={() => setExpanded(true)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-fg-muted transition-colors hover:bg-surface hover:text-fg-strong dark:hover:bg-white/[0.06]"
                  >
                    <Maximize2 size={11} /> 放大
                  </button>
                )}
                {renderMode && (
                  <button
                    type="button"
                    onClick={() => setViewMode((v) => (v === "preview" ? "source" : "preview"))}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-fg-muted transition-colors hover:bg-surface hover:text-fg-strong dark:hover:bg-white/[0.06]"
                  >
                    {viewMode === "preview" ? <Code2 size={11} /> : <Eye size={11} />}
                    {viewMode === "preview" ? "源码" : "画面"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={copyAnswer}
                  disabled={!cell.answerText}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-fg-muted transition-colors hover:bg-surface hover:text-fg-strong disabled:opacity-30 dark:hover:bg-white/[0.06]"
                >
                  {copied ? <Check size={11} className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={11} />}
                  {copied ? "已复制" : "复制"}
                </button>
              </div>
            </div>

            <div className="min-h-40 flex-1 p-3.5">
              {viewMode === "source" ? (
                <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-all rounded-xl border border-line bg-surface/60 p-3 font-mono text-xs leading-6 text-fg dark:bg-ink/70">
                  {cell.answerText || (live ? "…" : "")}
                </pre>
              ) : renderMode && !live && visualCode ? (
                <VisualStage mode={renderMode} code={visualCode} />
              ) : (
                <div
                  ref={answerRef}
                  onScroll={(event) => {
                    const el = event.currentTarget;
                    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
                    if (el.scrollTop < answerLastTopRef.current - 2 && gap > 24) {
                      answerStickRef.current = false;
                    } else if (gap < 32) {
                      answerStickRef.current = true;
                    }
                    answerLastTopRef.current = el.scrollTop;
                  }}
                  className="md-body max-h-80 overflow-auto pr-1 text-fg-strong"
                >
                  {cell.answerText ? (
                    renderMode && live ? (
                      <pre className="whitespace-pre-wrap break-all rounded-xl border border-line bg-surface/50 p-3 font-mono text-xs leading-5 text-fg-muted dark:bg-ink/60">
                        {cell.answerText}
                      </pre>
                    ) : (
                      <div className="mp-reading-column">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{cell.answerText}</ReactMarkdown>
                      </div>
                    )
                  ) : (
                    <span className="text-sm text-fg-faint">{live ? "生成中…" : "暂无输出"}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </article>

      {expanded && ((renderMode && visualCode) || (!renderMode && cell.answerText)) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm dark:bg-black/75"
          onClick={() => setExpanded(false)}
        >
          <div
            className={`flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-popover ${
              renderMode ? "h-[88vh] max-w-5xl" : "max-h-[86vh] max-w-4xl"
            }`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <div className="flex items-center gap-2 text-sm font-medium text-fg-strong">
                <span>{cell.modelName}</span>
                <span className="rounded bg-surface px-1.5 py-0.5 text-[11px] font-normal text-fg-muted">
                  {renderMode ? renderMode.toUpperCase() : "正文输出"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={copyAnswer}
                  className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs text-fg-muted transition-colors hover:border-fg-faint hover:text-fg-strong"
                >
                  {copied ? <Check size={12} className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={12} />}
                  {copied ? "已复制" : "复制"}
                </button>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="rounded-lg p-1 text-fg-muted transition-colors hover:bg-surface hover:text-fg-strong"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            {renderMode && visualCode ? (
              <div className="min-h-0 flex-1 p-4">
                <VisualStage mode={renderMode} code={visualCode} fullHeight />
              </div>
            ) : (
              <div className="md-body min-h-0 flex-1 overflow-auto px-6 py-5 text-fg-strong">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{cell.answerText}</ReactMarkdown>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function VisualStage({ mode, code, fullHeight }: { mode: VisualRenderMode; code: string; fullHeight?: boolean }) {
  if (mode === "svg") {
    const svgDoc = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#fff;overflow:hidden}svg{max-width:100%;max-height:100%;width:100%;height:100%;display:block}</style></head><body>${code}</body></html>`;
    return (
      <iframe
        title="SVG 画布预览"
        sandbox=""
        srcDoc={svgDoc}
        className={`rounded-xl border border-line bg-white ${
          fullHeight ? "h-full w-full" : "aspect-[16/10] w-full"
        }`}
      />
    );
  }
  return (
    <iframe
      title={mode === "3d" ? "3D 交互预览" : "HTML 实时预览"}
      sandbox="allow-scripts allow-forms allow-modals"
      srcDoc={code}
      className={`w-full rounded-xl border border-line ${mode === "3d" ? "bg-[#0b0f17]" : "bg-white"} ${fullHeight ? "h-full" : "h-[460px]"}`}
    />
  );
}
