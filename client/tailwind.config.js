/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: {
    relative: true,
    files: ["./index.html", "./src/**/*.{ts,tsx}"],
  },
  theme: {
    extend: {
      colors: {
        ink: "rgb(var(--mp-ink) / <alpha-value>)",
        sidebar: "rgb(var(--mp-sidebar) / <alpha-value>)",
        panel: "rgb(var(--mp-panel) / <alpha-value>)",
        panel2: "rgb(var(--mp-panel2) / <alpha-value>)",
        popover: "rgb(var(--mp-popover) / <alpha-value>)",
        surface: "rgb(var(--mp-surface) / <alpha-value>)",
        line: "rgb(var(--mp-line) / <alpha-value>)",
        accent: "rgb(var(--mp-accent) / <alpha-value>)",
        "accent-hover": "rgb(var(--mp-accent-hover) / <alpha-value>)",
        "accent-fg": "rgb(var(--mp-accent-fg) / <alpha-value>)",
        "accent-text": "rgb(var(--mp-accent-text) / <alpha-value>)",
        "fg-strong": "rgb(var(--mp-fg-strong) / <alpha-value>)",
        fg: "rgb(var(--mp-fg) / <alpha-value>)",
        "fg-muted": "rgb(var(--mp-fg-muted) / <alpha-value>)",
        "fg-faint": "rgb(var(--mp-fg-faint) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["SF Mono", "ui-monospace", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "var(--mp-shadow-card)",
        popover: "var(--mp-shadow-popover)",
      },
    },
  },
  plugins: [],
};
