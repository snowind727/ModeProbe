export type Theme = "light" | "dark";

const STORAGE_KEY = "modelprobe-theme";

export function readStoredTheme(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ignore storage errors */
  }
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "modelprobe-theme", theme }, "*");
    }
  } catch {
    /* ignore cross-origin postMessage errors */
  }
}

export function currentExportBg(): string {
  if (typeof document === "undefined") return "#F7F9FC";
  return document.documentElement.dataset.theme === "dark" ? "#0B0F17" : "#F7F9FC";
}
