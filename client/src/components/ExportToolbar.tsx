import { toPng } from "html-to-image";
import { Camera, Check, Copy } from "lucide-react";
import { useState } from "react";
import { currentExportBg } from "../lib/theme";

interface Props {
  disabled?: boolean;
  getMarkdown: () => string;
  target: () => HTMLElement | null;
  fileName: string;
}

export function ExportToolbar({ disabled, getMarkdown, target, fileName }: Props) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(getMarkdown());
      setCopied(true);
      setMessage("");
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setMessage("复制失败");
    }
  }

  async function exportPng() {
    const node = target();
    if (!node) return;
    setBusy(true);
    setMessage("");
    try {
      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: currentExportBg(),
        filter: (domNode) => !(domNode instanceof HTMLElement && domNode.dataset.exportIgnore === "true"),
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = fileName;
      link.click();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "导出失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2" data-export-ignore="true">
      {message && <span className="text-xs text-rose-600 dark:text-rose-300">{message}</span>}
      <button
        type="button"
        disabled={disabled || busy}
        onClick={exportPng}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs text-fg transition-colors hover:border-fg-faint hover:text-fg-strong disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Camera size={13} />
        {busy ? "导出中…" : "导出图片"}
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={copyMarkdown}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5 text-xs text-fg transition-colors hover:border-fg-faint hover:text-fg-strong disabled:cursor-not-allowed disabled:opacity-35"
      >
        {copied ? <Check size={13} className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={13} />}
        {copied ? "已复制" : "复制报告"}
      </button>
    </div>
  );
}
