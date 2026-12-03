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
      let saved;
      try {
        saved = window.localStorage.getItem("modelprobe-theme");
      } catch {}
      if (saved === "light" || saved === "dark") return saved;
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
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

    function createPersistentFrameHost() {
      let host = null;
      let iframe = null;
      let phase = "idle"; // idle | loading | ready | error
      let reloadKey = 0;
      let timer = null;
      const listeners = new Set();

      const notify = () => {
        for (const fn of listeners) fn(phase);
      };

      const setPhase = (next) => {
        if (phase === next) return;
        phase = next;
        notify();
      };

      const ensure = (title) => {
        if (host && iframe && document.body.contains(host)) {
          if (title) iframe.title = title;
          return { host, iframe };
        }
        host = document.createElement("div");
        host.dataset.plugin = `${PLUGIN_ID}:frame-host`;
        Object.assign(host.style, {
          position: "fixed",
          left: "0px",
          top: "0px",
          width: "0px",
          height: "0px",
          zIndex: "2",
          visibility: "hidden",
          opacity: "0",
          pointerEvents: "none",
          overflow: "hidden",
        });
        iframe = document.createElement("iframe");
        iframe.className = "dsh-mp-frame";
        iframe.allow = "clipboard-read; clipboard-write";
        iframe.title = title || "Model Probe";
        iframe.addEventListener("load", () => {
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
          setPhase("ready");
        });
        host.appendChild(iframe);
        document.body.appendChild(host);
        loadSrc();
        return { host, iframe };
      };

      const loadSrc = () => {
        if (!iframe) return;
        if (timer) clearTimeout(timer);
        setPhase("loading");
        iframe.src = `${APP_URL}?v=${reloadKey}`;
        timer = setTimeout(() => {
          timer = null;
          if (phase !== "ready") setPhase("error");
        }, 12000);
      };

      return {
        getPhase: () => phase,
        subscribe(fn) {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
        mountTo(rect, title) {
          const { host: el } = ensure(title);
          Object.assign(el.style, {
            left: `${Math.round(rect.left)}px`,
            top: `${Math.round(rect.top)}px`,
            width: `${Math.max(0, Math.round(rect.width))}px`,
            height: `${Math.max(0, Math.round(rect.height))}px`,
            visibility: phase === "ready" ? "visible" : "hidden",
            opacity: phase === "ready" ? "1" : "0",
            pointerEvents: phase === "ready" ? "auto" : "none",
          });
        },
        hide() {
          if (!host) return;
          Object.assign(host.style, {
            visibility: "hidden",
            opacity: "0",
            pointerEvents: "none",
          });
        },
        reload() {
          reloadKey += 1;
          loadSrc();
        },
        dispose() {
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
          if (host) {
            host.remove();
            host = null;
            iframe = null;
          }
          phase = "idle";
          listeners.clear();
        },
      };
    }

    function makePage(ctx, frameHost) {
      return function ModelProbePage() {
        const t = useTranslate(ctx);
        const clipRef = React.useRef(null);
        const [phase, setPhase] = React.useState(() => frameHost.getPhase());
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

        React.useEffect(() => frameHost.subscribe(setPhase), []);

        React.useEffect(() => {
          const clip = clipRef.current;
          if (!clip) return;
          const title = t("tab.title");
          let rafId = 0;
          const sync = () => {
            if (!clipRef.current) return;
            const rect = clipRef.current.getBoundingClientRect();
            frameHost.mountTo(rect, title);
          };
          const scheduleSync = () => {
            if (rafId) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(sync);
          };
          sync();
          const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleSync) : null;
          ro?.observe(clip);
          ro?.observe(document.body);
          window.addEventListener("resize", scheduleSync);
          return () => {
            if (rafId) cancelAnimationFrame(rafId);
            ro?.disconnect();
            window.removeEventListener("resize", scheduleSync);
            frameHost.hide();
          };
        }, [phase]);

        return h("div", { className: "dsh-mp-shell", "data-mp-theme": theme },
          h("div", { ref: clipRef, className: "dsh-mp-clip" }),
          phase === "loading" || phase === "idle"
            ? h("div", { className: "dsh-mp-state" }, h("div", null, t("panel.loading")))
            : null,
          phase === "error"
            ? h("div", { className: "dsh-mp-state" },
              h("div", null, t("panel.error")),
              h("div", { style: { display: "flex", gap: 8 } },
                h("button", { type: "button", onClick: () => frameHost.reload() }, t("panel.retry")),
                h("button", { type: "button", onClick: () => window.open(APP_URL, "_blank", "noopener") }, t("panel.openBrowser")),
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
        viewBox: "0 0 36 32",
        fill: "none",
        "aria-hidden": "true",
      },
        h("path", {
          className: "dsh-mp-icon-cheek",
          d: "M23.2 5.4C22 4.6 20.3 4 18.4 4.1C15.7 4.3 13.9 6.5 14.4 9.2C14.8 11.8 17.6 13.3 20 12.2C21.3 11.6 22.1 10.3 23.3 9L24.1 7.2Z",
        }),
        h("path", {
          d: "M23.4 4.2C21 2 16.8 1.9 13.8 4C10.8 6.1 9.8 9.8 8.5 13.6C12.2 12.2 16.6 12.7 18.8 15.2C21.3 18 21.1 22.8 18.2 26.2C16.2 28.5 13.4 29.6 10.4 30H21.8C26.8 30 30.2 26.2 30.2 21.2C30.2 17.6 28.4 14.8 26.2 13C25 12 24.4 10.6 25 9.4L23 9C21.8 10.2 21 11.4 19.8 12C17.6 13 15 11.6 14.6 9.1C14.2 6.6 16 4.5 18.5 4.3C20.1 4.2 21.4 4.8 22.4 5.5Z",
          fill: "currentColor",
        }),
        h("path", {
          d: "M1.5 30C4 24.5 6.2 19.2 8.6 16.5C10.6 14.3 14.2 13.8 16.4 15.6C18.8 17.6 18.8 21.8 16.2 25C13.4 28.4 8.2 30 1.5 30Z",
          fill: "currentColor",
        }),
        h("circle", { className: "dsh-mp-icon-eye", cx: "19.1", cy: "7.5", r: "1.55" }),
        h("path", { className: "dsh-mp-icon-beak-top", d: "M24.4 4.7Q29.2 4.7 33.6 6.2L23.5 7.6Z" }),
        h("path", { className: "dsh-mp-icon-beak-bottom", d: "M23.5 7.6L33.6 6.2L25.4 9.1Z" }),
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

        const frameHost = createPersistentFrameHost();
        ctx.effect(() => () => frameHost.dispose(), "model-probe: persistent frame host");

        const Page = makePage(ctx, frameHost);
        ctx.slots.inject("main", () => ctx.slots.register({
          name: "main",
          key: PANEL_ID,
        }, Page));
      },
    };
  },
});
