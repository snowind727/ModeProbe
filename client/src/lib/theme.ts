export type Theme = "system" | "light" | "dark";

const STORAGE_KEY = "modelprobe-theme";

export function readStoredTheme(): Theme {
  if (typeof window === "undefined") return "system";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  const systemDark = typeof window !== "undefined" && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = theme === "system" ? (systemDark ? "dark" : "light") : theme;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.classList.toggle("dark", resolved === "dark");
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ignore storage errors */
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "modelprobe-theme", theme: resolved }, "*");
    }
  } catch {
    /* ignore cross-origin postMessage errors */
  }
}

export function watchTheme(theme: Theme): () => void {
  applyTheme(theme);
  if (theme !== "system" || typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const update = () => applyTheme(theme);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

export function currentExportBg(): string {
  if (typeof document === "undefined") return "#F7F9FC";
  return document.documentElement.dataset.theme === "dark" ? "#0B0F17" : "#F7F9FC";
}
