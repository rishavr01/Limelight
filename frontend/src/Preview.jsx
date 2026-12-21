import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";

export function Preview({ children, paths }) {
  const [width, resize] = useState(390),
    [path, go] = useState("/"),
    [mode, setMode] = useState("draft"),
    [doc, mount] = useState(null),
    [scale, zoom] = useState(1),
    [refresh, reload] = useState(0),
    [fullScreen, setFullScreen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => zoom(Math.min(1, entry.contentRect.width / width)));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [width]);
  useEffect(() => {
    const update = () => setFullScreen(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  function init(e) {
    const d = e.currentTarget.contentDocument;
    document
      .querySelectorAll("link[rel=stylesheet],style")
      .forEach((node) => d.head.append(node.cloneNode(true)));
    d.addEventListener("click", (event) => {
      const link = event.target.closest("a");
      if (!link) return;
      event.preventDefault();
      const href = link.getAttribute("href");
      if (paths.includes(href.split("?")[0])) {
        go(href);
        d.defaultView.scrollTo(0, 0);
      }
    });
    d.addEventListener("submit", (e) => e.preventDefault());
    mount(d);
  }
  return (
    <div className="store-preview">
      <div className="tools">
        <label>Preview mode<select aria-label="Preview mode" value={mode} onChange={(e) => setMode(e.target.value)}><option value="draft">Unsaved draft</option><option value="published">Published site</option></select></label>
        {Object.entries({ Desktop: 1440, Tablet: 768, Mobile: 390 }).map(([label, w]) => (
          <button key={w} aria-pressed={width === w} onClick={() => resize(w)}>
            {label}
          </button>
        ))}
        <select aria-label="Preview page" value={path.split("?")[0]} onChange={(e) => go(e.target.value)}>
          {paths.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <span>
          {width} px · {Math.round(scale * 100)}%
        </span>
        <strong role="status">{mode === "draft" ? "Private draft preview" : "Published website preview"}</strong>
        <button type="button" onClick={() => reload((v) => v + 1)}>Refresh preview</button>
        <button type="button" aria-pressed={fullScreen} onClick={() => document.fullscreenElement ? document.exitFullscreen?.() : box.current?.requestFullscreen?.()}>{fullScreen ? "Exit full screen" : "Full screen"}</button>
        {mode === "published" && <button type="button" onClick={() => window.open(new URL(path, location.origin), "_blank", "noopener,noreferrer")}>Open published site in new tab ↗</button>}
      </div>
      <div className="store-preview-frame" ref={box} style={{ overflow: "hidden", height: Math.ceil(850 * scale), background: "#eee" }}>
        <iframe
          key={refresh}
          title="Live storefront"
          srcDoc="<!doctype html><html><head></head><body></body></html>"
          onLoad={init}
          style={{
            border: 0,
            width,
            height: 850,
            transformOrigin: "top left",
            transform: "scale(" + scale + ")",
          }}
        />
        {doc && createPortal(children(path, mode), doc.body)}
      </div>
    </div>
  );
}
export function Comparison({ saved, draft }) {
  const [open, show] = useState(false);
  if (!open) return <button onClick={() => show(true)}>Compare with editor</button>;
  const changes = [];
  function compare(a = {}, b = {}, prefix = "") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (k === "sections") {
        for (let i = 0; i < Math.max(a.sections.length, b.sections.length); i++)
          compare(a.sections[i], b.sections[i], "Section " + (i + 1) + " · ");
      } else if (a[k] !== b[k]) changes.push([prefix + k, a[k], b[k]]);
    }
  }
  compare(saved, draft);
  return (
    <>
      <button onClick={() => show(false)}>Close comparison</button>
      <table>
        <thead>
          <tr>
            <th>Field</th>
            <th>Saved</th>
            <th>Editor</th>
          </tr>
        </thead>
        <tbody>
          {changes.map(([key, a, b]) => (
            <tr key={key}>
              <td>{key}</td>
              <td>{String(a ?? "—")}</td>
              <td>{String(b ?? "—")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!changes.length && "Identical"}
    </>
  );
}
