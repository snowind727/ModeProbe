import type { ModelConfigView, RunRecord, TestCase } from "@shared/types";
import { Cpu, Gauge, History, Library, Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api } from "./api/client";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { OxpeckerLogo } from "./components/OxpeckerLogo";
import { applyTheme, readStoredTheme, type Theme } from "./lib/theme";
import { ArenaPage } from "./pages/ArenaPage";
import { CasesPage } from "./pages/CasesPage";
import { ModelsPage } from "./pages/ModelsPage";

type Tab = "arena" | "cases" | "models";

export function App() {
  const [tab, setTab] = useState<Tab>("arena");
  const [theme, setTheme] = useState<Theme>(() => readStoredTheme());
  const [models, setModels] = useState<ModelConfigView[]>([]);
  const [cases, setCases] = useState<TestCase[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [focusCaseId, setFocusCaseId] = useState<string | null>(null);
  const [replay, setReplay] = useState<RunRecord | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const reload = useCallback(async () => {
    const [nextModels, nextCases] = await Promise.all([api.models(), api.cases()]);
    setModels(nextModels);
    setCases(nextCases);
  }, []);

  useEffect(() => {
    reload().catch((err: Error) => setError(err.message));
  }, [reload]);

  const clearFocus = useCallback(() => setFocusCaseId(null), []);
  const clearReplay = useCallback(() => setReplay(null), []);

  return (
    <div className="flex min-h-full flex-col bg-ink text-fg">
      <header className="sticky top-0 z-20 bg-ink/80 backdrop-blur-md">
        <div className="mp-workspace grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="flex min-w-0 items-center">
            <button
              type="button"
              onClick={() => setTab("arena")}
              className="group inline-flex items-center gap-2.5 rounded-xl py-0.5 pr-2 text-left transition-opacity hover:opacity-90"
            >
              <OxpeckerLogo size={34} className="shrink-0 transition-transform group-hover:scale-105" />
              <span className="flex flex-col leading-none">
                <span className="mp-brand-wordmark text-[17px] tracking-[-0.03em]">
                  <span className="font-bold text-fg-strong">Model</span>
                  <span className="font-semibold text-[var(--mp-brand-probe)]">Probe</span>
                </span>
                <span className="mt-1 inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-[3px] rounded-full bg-accent/45 dark:bg-accent/65" />
                  <span className="text-[10.5px] font-medium tracking-[0.22em] text-fg-muted">模型探针</span>
                </span>
              </span>
            </button>
          </div>

          <nav
            aria-label="主导航"
            className="order-3 col-span-2 inline-flex min-w-0 max-w-full items-center gap-1 overflow-x-auto justify-self-center rounded-full border border-line/80 bg-surface/85 p-1 shadow-[0_2px_10px_rgba(15,23,42,0.05)] backdrop-blur-md lg:order-none lg:col-span-1 dark:border-white/[0.08] dark:bg-panel/90 dark:shadow-[0_4px_18px_rgba(0,0,0,0.35)]"
          >
            <NavPill active={tab === "arena" && !historyOpen} icon={<Gauge size={14} />} onClick={() => { setHistoryOpen(false); setTab("arena"); }}>
              评测台
            </NavPill>
            <NavPill active={tab === "cases" && !historyOpen} icon={<Library size={14} />} onClick={() => { setHistoryOpen(false); setTab("cases"); }}>
              用例库
            </NavPill>
            <NavPill active={tab === "models" && !historyOpen} icon={<Cpu size={14} />} onClick={() => { setHistoryOpen(false); setTab("models"); }}>
              模型配置
            </NavPill>
            <NavPill active={historyOpen} icon={<History size={14} />} onClick={() => setHistoryOpen(true)}>
              历史记录
            </NavPill>
          </nav>

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === "light" ? "dark" : "light"))}
              title={theme === "light" ? "切换到深色主题" : "切换到浅色主题"}
              aria-label={theme === "light" ? "切换到深色主题" : "切换到浅色主题"}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line/80 bg-panel/90 text-fg-muted shadow-[0_2px_8px_rgba(15,23,42,0.04)] transition-colors hover:border-fg-faint hover:text-fg-strong dark:border-white/[0.08] dark:bg-panel/90 dark:shadow-none"
            >
              {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            </button>
          </div>
        </div>
      </header>

      <main className="mp-workspace min-w-0 flex-1 pb-10 pt-2">
        {error && (
          <p className="mb-4 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-sm text-rose-700 dark:border-rose-400/25 dark:bg-rose-500/10 dark:text-rose-200">
            {error}
          </p>
        )}
        <div className={tab === "arena" ? "contents" : "hidden"}>
          <ArenaPage
            models={models}
            cases={cases}
            focusCaseId={focusCaseId}
            replay={replay}
            onFocusConsumed={clearFocus}
            onReplayConsumed={clearReplay}
            onOpenModels={() => setTab("models")}
          />
        </div>
        {tab === "cases" && (
          <CasesPage
            cases={cases}
            onChanged={reload}
            onRun={(id) => {
              setFocusCaseId(id);
              setTab("arena");
            }}
          />
        )}
        {tab === "models" && <ModelsPage models={models} onChanged={reload} />}
      </main>

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onReplay={async (id) => {
          const run = await api.run(id);
          setReplay(run);
          setHistoryOpen(false);
          setTab("arena");
        }}
      />
    </div>
  );
}

function NavPill({ active, icon, onClick, children }: { active: boolean; icon: ReactNode; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] transition-all ${
        active
          ? "bg-panel font-medium text-fg-strong shadow-[0_1px_4px_rgba(15,23,42,0.08)] dark:bg-white/[0.12] dark:text-white dark:shadow-none"
          : "text-fg-muted hover:text-fg-strong"
      }`}
    >
      <span className={active ? "text-accent" : "text-fg-faint"}>{icon}</span>
      <span>{children}</span>
    </button>
  );
}
