import type { CaseModelRunResult, InferenceEngine, VisualRenderMode } from "@shared/types";
import { AlertTriangle, Brain, Check, ChevronDown, Code2, Copy, Eye, Maximize2, MessageSquareText, Play, RotateCcw, Square, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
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
  const [selectedStageIndex, setSelectedStageIndex] = useState<number | null>(null);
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

  const selectedStage = cell.stages?.[selectedStageIndex ?? cell.activeStage ?? -1];
  const shownThinking = selectedStage?.thinkingText ?? cell.thinkingText;
  const shownAnswer = selectedStage?.answerText ?? cell.answerText;
  const thinkingMetrics = cell.stages?.length ? selectedStage?.metrics : metrics;
  const visualCode = useMemo(() => {
    if (!renderMode) return null;
    if (cell.stages?.length) {
      if (selectedStageIndex != null) return selectedStage?.code ?? null;
      return [...cell.stages].reverse().find((stage) => stage.code)?.code ?? null;
    }
    return extractVisualCode(shownAnswer, renderMode);
  }, [cell.stages, selectedStageIndex, selectedStage, shownAnswer, renderMode]);

  useEffect(() => {
    if (!cell.stages?.length) setSelectedStageIndex(null);
  }, [cell.stages?.length]);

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
  }, [shownThinking, live]);

  useEffect(() => {
    if (!shownThinking) {
      stickBottomRef.current = true;
      thinkLastTopRef.current = 0;
    }
  }, [shownThinking]);

  useEffect(() => {
    const el = answerRef.current;
    if (!el || !live || !answerStickRef.current) return;
    el.scrollTop = el.scrollHeight;
    answerLastTopRef.current = el.scrollTop;
  }, [shownAnswer, live]);

  useEffect(() => {
    if (!shownAnswer) {
      answerStickRef.current = true;
      answerLastTopRef.current = 0;
    }
  }, [shownAnswer]);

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
    await navigator.clipboard.writeText(visualCode ?? shownAnswer);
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
          {!!cell.stages?.length && (
            <div className="rounded-xl border border-line bg-surface/50 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted">
                <span>规划执行 · {cell.stages.length > 1 ? "3 个生成阶段" : "正在规划"}</span>
                <span>指标包含规划与各阶段请求</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {cell.stages.map((stage, index) => (
                  <button
                    key={index}
                    type="button"
                    disabled={stage.status === "pending"}
                    onClick={() => setSelectedStageIndex(index === cell.activeStage ? null : index)}
                    className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors disabled:opacity-40 ${
                      index === (selectedStageIndex ?? cell.activeStage)
                        ? "border-accent bg-accent/10 text-accent-text"
                        : "border-line text-fg-muted hover:text-fg-strong"
                    }`}
                  >
                    <span>{index === 0 ? "规划" : `阶段 ${index}`} · {stage.title}</span>
                    <span className="ml-2 text-fg-faint">
                      {{ pending: "等待", running: "进行中", completed: "完成", error: "失败", aborted: "已停止" }[stage.status]}
                      {stage.metrics ? ` · ${fmtMs(stage.metrics.totalMs)}` : ""}
                    </span>
                  </button>
                ))}
              </div>
              {selectedStage && <p className="mt-2 text-xs leading-5 text-fg-muted">{selectedStage.task}</p>}
              {selectedStage?.errorMessage && <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">{selectedStage.errorMessage}</p>}
            </div>
          )}
          {shownThinking && (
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
                    {thinkingMetrics?.thinkingMs != null ? fmtMs(thinkingMetrics.thinkingMs) : ""}
                    {thinkingMetrics?.thinkingTokens
                      ? `${thinkingMetrics?.thinkingMs != null ? " · " : ""}${thinkingMetrics.tokenCountSource === "estimated" ? "~" : ""}${thinkingMetrics.thinkingTokens} tok`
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
                  {shownThinking}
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
                {((renderMode && visualCode) || (!renderMode && shownAnswer)) && (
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
                  disabled={!shownAnswer && !visualCode}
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
                  {shownAnswer || visualCode || (live ? "…" : "")}
                </pre>
              ) : renderMode && visualCode && (!live || !!cell.stages?.length) ? (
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
                  {shownAnswer ? (
                    renderMode && live ? (
                      <pre className="whitespace-pre-wrap break-all rounded-xl border border-line bg-surface/50 p-3 font-mono text-xs leading-5 text-fg-muted dark:bg-ink/60">
                        {shownAnswer}
                      </pre>
                    ) : (
                      <div className="mp-reading-column">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{shownAnswer}</ReactMarkdown>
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

      {expanded && ((renderMode && visualCode) || (!renderMode && shownAnswer)) && (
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
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{shownAnswer}</ReactMarkdown>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// 沙盒 iframe（不开启 allow-same-origin）在 opaque origin 下访问 Storage / cookie / history 会抛 SecurityError。
// 注入轻量内存垫片与运行时异常上报，既保持沙盒隔离，也能在模型代码报错时直观展示原因。
function buildSandboxShim(channelId: string): string {
  const id = JSON.stringify(channelId);
  return `<script>(function(){var cid=${id};function rep(msg){try{if(msg&&window.parent)window.parent.postMessage({type:"mp-preview-error",id:cid,message:String(msg).slice(0,400)},"*");}catch(_){}}window.addEventListener("error",function(e){if(e&&e.target&&e.target!==window&&e.target.tagName==="SCRIPT"){rep("脚本加载失败: "+(e.target.src||"unknown"));return;}if(e&&e.message){rep(e.message+(e.lineno?" (L"+e.lineno+")":""));}},true);window.addEventListener("unhandledrejection",function(e){var r=e&&e.reason;rep(r&&r.message?r.message:String(r||"Unhandled Promise Rejection"));});function s(){var m=Object.create(null);return{get length(){return Object.keys(m).length},key:function(i){var k=Object.keys(m);return i>=0&&i<k.length?k[i]:null},getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[String(k)]=String(v)},removeItem:function(k){delete m[String(k)]},clear:function(){m=Object.create(null)}};}["localStorage","sessionStorage"].forEach(function(n){try{var x=window[n];x.setItem("__mp","1");x.removeItem("__mp");}catch(_){try{Object.defineProperty(window,n,{value:s(),configurable:true});}catch(_){}}});try{void document.cookie;}catch(_){var ck="";try{Object.defineProperty(document,"cookie",{get:function(){return ck},set:function(v){ck=String(v)},configurable:true});}catch(_){}};["pushState","replaceState"].forEach(function(fn){try{var o=history[fn];if(typeof o==="function"){history[fn]=function(){try{return o.apply(this,arguments);}catch(_){}};}}catch(_){}});})();</script>`;
}

// 弹窗内的页面脚本可能在布局完成前测得 0×0；加载后等两帧，再让 Canvas / WebGL 按实际尺寸重绘。
const PREVIEW_LAYOUT_SHIM = `<script>addEventListener("load",function(){requestAnimationFrame(function(){requestAnimationFrame(function(){dispatchEvent(new Event("resize"));});});},{once:true});</script>`;

function injectSandboxShim(html: string, channelId: string): string {
  const shim = buildSandboxShim(channelId) + PREVIEW_LAYOUT_SHIM;
  const scriptIdx = html.search(/<script\b/i);
  const headMatch = /<head\b[^>]*>/i.exec(html);
  if (headMatch && (scriptIdx === -1 || headMatch.index < scriptIdx)) {
    const at = headMatch.index + headMatch[0].length;
    return `${html.slice(0, at)}${shim}${html.slice(at)}`;
  }
  const htmlMatch = /<html\b[^>]*>/i.exec(html);
  if (htmlMatch && (scriptIdx === -1 || htmlMatch.index < scriptIdx)) {
    const at = htmlMatch.index + htmlMatch[0].length;
    return `${html.slice(0, at)}${shim}${html.slice(at)}`;
  }
  const doctypeMatch = /<!doctype\b[^>]*>/i.exec(html);
  if (doctypeMatch) {
    const at = doctypeMatch.index + doctypeMatch[0].length;
    return `${html.slice(0, at)}${shim}${html.slice(at)}`;
  }
  return `${shim}${html}`;
}

function VisualStage({ mode, code, fullHeight }: { mode: VisualRenderMode; code: string; fullHeight?: boolean }) {
  const channelId = useId();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [dismissed, setDismissed] = useState(false);

  const srcDoc = useMemo(
    () => (mode === "svg" ? "" : injectSandboxShim(code, channelId)),
    [mode, code, channelId],
  );

  useEffect(() => {
    setErrors([]);
    setDismissed(false);
  }, [code, mode]);

  useEffect(() => {
    if (mode === "svg") return;
    function onMessage(event: MessageEvent) {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { type?: string; id?: string; message?: string } | null;
      if (!data || data.type !== "mp-preview-error" || data.id !== channelId || !data.message) return;
      setErrors((prev) => (prev.includes(data.message!) || prev.length >= 5 ? prev : [...prev, data.message!]));
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [mode, channelId]);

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
    <div className={`relative w-full ${fullHeight ? "h-full" : "h-[460px]"}`}>
      <iframe
        ref={iframeRef}
        title={mode === "3d" ? "3D 交互预览" : "HTML 实时预览"}
        sandbox="allow-scripts allow-forms allow-modals allow-pointer-lock allow-downloads"
        allow="fullscreen; autoplay"
        srcDoc={srcDoc}
        className={`h-full w-full rounded-xl border border-line ${mode === "3d" ? "bg-[#0b0f17]" : "bg-white"}`}
      />
      {errors.length > 0 && !dismissed && (
        <div
          title={errors.join("\n")}
          className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-lg border border-rose-300/90 bg-rose-50/95 px-3 py-1.5 text-xs text-rose-700 shadow-sm backdrop-blur-md dark:border-rose-400/30 dark:bg-rose-950/90 dark:text-rose-200"
        >
          <AlertTriangle size={13} className="shrink-0 text-rose-500 dark:text-rose-400" />
          <span className="min-w-0 flex-1 truncate font-mono text-[11px]">
            页面运行报错：{errors[0]}
          </span>
          {errors.length > 1 && (
            <span className="shrink-0 rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px]">
              +{errors.length - 1}
            </span>
          )}
          <button
            type="button"
            aria-label="关闭报错提示"
            onClick={() => setDismissed(true)}
            className="shrink-0 rounded p-0.5 text-rose-500 transition-colors hover:bg-rose-500/15 dark:text-rose-300"
          >
            <X size={12} />
          </button>
        </div>
      )}
    </div>
  );
}
