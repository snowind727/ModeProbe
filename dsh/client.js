window.__ModuleLoader__.load({
  id: "@local/dsh-model-probe",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    const NS = "modelProbe";
    const PLUGIN_ID = "@local/dsh-model-probe";
    const PANEL_ID = "model-probe";
    const APP_URL = "/api/model-probe/";

    const DICTS = {
      zh: {
        "tab.title": "模型探针",
        "panel.loading": "正在打开模型探针…",
        "panel.error": "模型探针加载失败",
        "panel.retry": "重新加载",
        "panel.openBrowser": "在浏览器打开",
      },
      en: {
        "tab.title": "Model Probe",
        "panel.loading": "Opening Model Probe…",
        "panel.error": "Model Probe failed to load",
        "panel.retry": "Reload",
        "panel.openBrowser": "Open in browser",
      },
    };

    const CSS = `
/* macOS 收起左侧栏后，侧栏整列消失，红绿灯和 shell.leading（重新打开 / 新会话）
   改挂在主面板左上角。--dsh-frame-leading-clearance 只在这个座位挂上时才有值。
   iframe 会盖住同层控件，所以把画面下移到顶栏净空之下，并裁在自己的盒子里。
   侧栏展开时该变量为 0，页面仍顶格。 */
.dsh-mp-shell {
  /* 按钮底边在 39px。条高 44px，内容整体上移，按钮下仍留一截。
     顶条只用实色对齐侧栏和主区，不能夹一条半透明线，否则会透出宿主白底。 */
  --dsh-mp-chrome: clamp(0px, var(--dsh-frame-leading-clearance, 0px), 44px);
  position: relative;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding-top: var(--dsh-mp-chrome);
  pointer-events: none;
  background: #f7f9fc;
}
.dsh-mp-shell[data-mp-theme="dark"] {
  background: #0b0f17;
}
html:has(.dsh-mp-shell[data-mp-theme="light"]) [data-sidebar-opener],
html:has(.dsh-mp-shell[data-mp-theme="light"]) div:has(> [data-sidebar-opener]) button,
html:has(.dsh-mp-shell[data-mp-theme="light"]) div:has(> * > [data-sidebar-opener]) button {
  color: #334155;
}
html:has(.dsh-mp-shell[data-mp-theme="light"]) [data-sidebar-opener]:hover,
html:has(.dsh-mp-shell[data-mp-theme="light"]) div:has(> [data-sidebar-opener]) button:hover,
html:has(.dsh-mp-shell[data-mp-theme="light"]) div:has(> * > [data-sidebar-opener]) button:hover {
  background: rgba(15, 23, 42, 0.06);
  color: #0f172a;
}
html:has(.dsh-mp-shell[data-mp-theme="dark"]) [data-sidebar-opener],
html:has(.dsh-mp-shell[data-mp-theme="dark"]) div:has(> [data-sidebar-opener]) button,
html:has(.dsh-mp-shell[data-mp-theme="dark"]) div:has(> * > [data-sidebar-opener]) button {
  color: #e5e7eb;
}
html:has(.dsh-mp-shell[data-mp-theme="dark"]) [data-sidebar-opener]:hover,
html:has(.dsh-mp-shell[data-mp-theme="dark"]) div:has(> [data-sidebar-opener]) button:hover,
html:has(.dsh-mp-shell[data-mp-theme="dark"]) div:has(> * > [data-sidebar-opener]) button:hover {
  background: rgba(255,255,255,0.08);
  color: #fff;
}
.dsh-mp-clip { pointer-events: auto; position: relative; flex: 1; min-height: 0; overflow: hidden; transform: translateZ(0); }
.dsh-mp-frame { width: 100%; height: 100%; border: 0; display: block; background: #f7f9fc; }
.dsh-mp-shell[data-mp-theme="dark"] .dsh-mp-frame { background: #0b0f17; }
.dsh-mp-state { pointer-events: auto; position: absolute; left: 0; right: 0; bottom: 0; top: var(--dsh-mp-chrome); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; background: #f7f9fc; color: #64748b; font: 13px/1.6 system-ui, sans-serif; }
.dsh-mp-shell[data-mp-theme="dark"] .dsh-mp-state { background: #0b0f17; color: #94a3b8; }
.dsh-mp-state button { height: 30px; padding: 0 14px; border-radius: 6px; border: 1px solid rgba(15,23,42,.14); background: #ffffff; color: #334155; font: inherit; cursor: pointer; }
.dsh-mp-shell[data-mp-theme="dark"] .dsh-mp-state button { border-color: rgba(255,255,255,.12); background: transparent; color: inherit; }
.dsh-mp-icon-cheek { fill: transparent; }
.dsh-mp-icon-eye { fill: currentColor; }
.dsh-mp-icon-beak-top { fill: #ff563f; }
.dsh-mp-icon-beak-bottom { fill: #dc3626; }
html.dark .dsh-mp-icon-cheek, html[data-theme="dark"] .dsh-mp-icon-cheek, [data-theme="dark"] .dsh-mp-icon-cheek { fill: #cbd5e1; }
html.dark .dsh-mp-icon-eye, html[data-theme="dark"] .dsh-mp-icon-eye, [data-theme="dark"] .dsh-mp-icon-eye { fill: #0f172a; }
html.dark .dsh-mp-icon-beak-top, html[data-theme="dark"] .dsh-mp-icon-beak-top, [data-theme="dark"] .dsh-mp-icon-beak-top { fill: #ff7a66; }
html.dark .dsh-mp-icon-beak-bottom, html[data-theme="dark"] .dsh-mp-icon-beak-bottom, [data-theme="dark"] .dsh-mp-icon-beak-bottom { fill: #f04838; }
@media (prefers-color-scheme: dark) {
  html:not(.light):not([data-theme="light"]) .dsh-mp-icon-cheek { fill: #cbd5e1; }
  html:not(.light):not([data-theme="light"]) .dsh-mp-icon-eye { fill: #0f172a; }
  html:not(.light):not([data-theme="light"]) .dsh-mp-icon-beak-top { fill: #ff7a66; }
  html:not(.light):not([data-theme="light"]) .dsh-mp-icon-beak-bottom { fill: #f04838; }
}
`;

    function readTheme() {
      try {
        return window.localStorage.getItem("modelprobe-theme") === "dark" ? "dark" : "light";
      } catch {
        return "light";
      }
    }

    function translateNow(ctx, key) {
      try {
        const value = ctx.locale.translate(NS, key);
        return typeof value === "string" ? value : key;
      } catch {
        return DICTS.zh[key] || key;
      }
    }

    function useTranslate(ctx) {
      const [, setTick] = React.useState(0);
      React.useEffect(() => {
        let alive = true;
        const bump = () => { if (alive) setTick((value) => value + 1); };
        try {
          const dispose = ctx.locale.subscribe?.(bump);
          return () => { alive = false; try { dispose?.(); } catch { /* disposed */ } };
        } catch {
          return () => { alive = false; };
        }
      }, []);
      return (key) => translateNow(ctx, key);
    }

    function makePage(ctx) {
      return function ModelProbePage() {
        const t = useTranslate(ctx);
        const [phase, setPhase] = React.useState("loading");
        const [reloadKey, setReloadKey] = React.useState(0);
        const [src, setSrc] = React.useState(APP_URL);
        const [theme, setTheme] = React.useState(readTheme);

        React.useEffect(() => {
          function onMessage(event) {
            if (event.data && event.data.type === "modelprobe-theme") {
              setTheme(event.data.theme === "dark" ? "dark" : "light");
            }
          }
          function onStorage(event) {
            if (event.key === "modelprobe-theme") setTheme(readTheme());
          }
          window.addEventListener("message", onMessage);
          window.addEventListener("storage", onStorage);
          return () => {
            window.removeEventListener("message", onMessage);
            window.removeEventListener("storage", onStorage);
          };
        }, []);

        React.useEffect(() => {
          setPhase("loading");
          const timer = setTimeout(() => {
            setPhase((current) => (current === "ready" ? current : "error"));
          }, 12000);
          return () => clearTimeout(timer);
        }, [reloadKey, src]);

        return h("div", { className: "dsh-mp-shell", "data-mp-theme": theme },
          h("div", { className: "dsh-mp-clip" },
            h("iframe", {
              key: `${reloadKey}:${src}`,
              className: "dsh-mp-frame",
              src: `${src}?v=${reloadKey}`,
              title: t("tab.title"),
              allow: "clipboard-read; clipboard-write",
              onLoad: () => setPhase("ready"),
            }),
          ),
          phase === "loading" ? h("div", { className: "dsh-mp-state" }, h("div", null, t("panel.loading"))) : null,
          phase === "error"
            ? h("div", { className: "dsh-mp-state" },
              h("div", null, t("panel.error")),
              h("div", { style: { display: "flex", gap: 8 } },
                h("button", { type: "button", onClick: () => setReloadKey((value) => value + 1) }, t("panel.retry")),
                h("button", { type: "button", onClick: () => window.open(src, "_blank", "noopener") }, t("panel.openBrowser")),
              ))
            : null,
        );
      };
    }

    function PanelIcon(props) {
      const size = props && typeof props.size === "number" ? props.size : 18;
      return h("svg", {
        width: size,
        height: size,
        viewBox: "0 0 32 32",
        fill: "none",
        "aria-hidden": "true",
      },
        h("path", {
          className: "dsh-mp-icon-cheek",
          d: "M19.2 6C18.2 5.2 16.9 4.7 15.2 5C12.7 5.5 11.4 8.1 12 10.5C12.8 13 15.4 14.2 17.9 13.9C17.8 12.3 18.2 10.7 19.5 9.3L20.1 7.6Z",
        }),
        h("path", {
          d: "M20 4.2C18 2.4 14.5 2.1 12 3.6C9.5 5.1 8.7 8 8.3 11.2C8 12.9 7.5 14.2 6.7 15.2C11.2 14.2 16 16.2 18.2 20.5C19.8 23.6 20 27.2 19.2 30.2H23.6C24.8 26.4 24.5 21.6 22.3 17.6C20.9 15.1 20.2 12.6 21.4 10.6L19.3 9.4C18 10.7 17.6 12.3 17.7 13.7C15.4 14 12.9 12.8 12.2 10.4C11.6 8.1 12.9 5.6 15.3 5.1C16.9 4.8 18.2 5.4 19 6.2Z",
          fill: "currentColor",
        }),
        h("path", {
          d: "M6 17.6C10.2 16.4 14.8 18.4 16.6 22.4C17.7 24.9 17.9 27.7 17.1 30.2H2C3.2 25.6 4.3 20.6 6 17.6Z",
          fill: "currentColor",
        }),
        h("circle", { className: "dsh-mp-icon-eye", cx: "16.1", cy: "8.4", r: "1.55" }),
        h("path", { className: "dsh-mp-icon-beak-top", d: "M21.4 4.6Q25.4 4.6 29 6.1L20.4 7.9Z" }),
        h("path", { className: "dsh-mp-icon-beak-bottom", d: "M20.4 7.9L29 6.1L22.4 9.6Z" }),
      );
    }

    return {
      inject: ["slots", "locale"],
      apply(ctx) {
        const disposers = [];
        for (const language of ["zh", "en"]) {
          try {
            disposers.push(ctx.locale.register(NS, language, DICTS[language]));
          } catch {
            /* reload may already own this namespace */
          }
        }
        ctx.effect(() => () => {
          for (const dispose of disposers) {
            try { dispose(); } catch { /* already disposed */ }
          }
        }, "model-probe: locale dictionaries");

        ctx.effect(() => {
          const tag = document.createElement("style");
          tag.dataset.plugin = PLUGIN_ID;
          tag.textContent = CSS;
          document.head.appendChild(tag);
          return () => tag.remove();
        }, "model-probe: styles");

        ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
          name: "sidebar.panellist",
          id: PANEL_ID,
          order: 28,
          label: () => translateNow(ctx, "tab.title"),
        }, PanelIcon));

        const Page = makePage(ctx);
        ctx.slots.inject("main", () => ctx.slots.register({
          name: "main",
          key: PANEL_ID,
        }, Page));
      },
    };
  },
});
