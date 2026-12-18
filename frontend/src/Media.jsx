import React, { useState, useEffect } from "react";
import { websiteApi as api } from "./services/api";
import { readSlides, unpack, sensitive } from "./deck";
const folders = [
  "Company Logos",
  "Homepage",
  "Services",
  "Portfolio",
  "Client Logos",
  "Machinery",
  "Workshop",
  "Videos",
  "Documents",
];
const message = (e) => e.response?.data?.message || e.message;
async function send(file, folder, say) {
  // Re-encode pixels so EXIF, GPS and embedded previews never enter the public library.
  if (["Documents", "Videos"].includes(folder)) {
    return api.postForm(
      "/site/media",
      { file, folder },
      { onUploadProgress: (e) => say(Math.round((100 * e.loaded) / e.total) + "%") },
    );
  }
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.max(1, bitmap.width * scale);
  canvas.height = Math.max(1, bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.88));
  if (!blob) throw Error("Cannot encode image");
  return api.postForm(
    "/site/media",
    { file: new File([blob], file.name + ".webp", { type: "image/webp" }), folder },
    { onUploadProgress: (e) => say(Math.round((100 * e.loaded) / e.total) + "%") },
  );
}
export function Importer({ upload, append }) {
  const [images, set] = useState([]),
    [slides, text] = useState([]),
    [chosen, pick] = useState([]),
    [info, say] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => () => images.forEach((i) => URL.revokeObjectURL(i.url)), [images]);
  async function parse(file) {
    if (!file) return;
    wait(true);
    result({});
    pick([]);
    set([]);
    text([]);
    try {
      const data = readSlides(await unpack(file));
      text(data.slides);
      set(data.images);
      say("Review each selection before uploading.");
    } catch (e) {
      say(message(e));
    } finally {
      wait(false);
    }
  }
  const [destination, selectFolder] = useState("Portfolio");
  const [scan, result] = useState({});
  async function inspect(item) {
    try {
      const bitmap = await createImageBitmap(item.file);
      const words = await new window.TextDetector().detect(bitmap);
      bitmap.close();
      result((old) => ({
        ...old,
        [item.url]: words.map((w) => w.rawValue).join(" ") || "No text detected. Check visually.",
      }));
    } catch {
      result((old) => ({ ...old, [item.url]: "OCR unavailable. Check visually." }));
    }
  }
  async function save() {
    wait(true);
    try {
      for (const item of chosen) {
        await send(item.file, destination, say);
        pick((list) => list.filter((i) => i !== item));
      }
      say("Added to Media. Choose images there for the logo or portfolio.");
    } catch (e) {
      say(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <article>
      <h3>Import portfolio PowerPoint</h3>
      <p>
        The deck stays on this device. Check for personal details, financial documents, GPS overlays and
        screenshots. Only upload approved public images. Embedded metadata is removed.
      </p>
      <input type="file" disabled={busy} accept=".pptx" onChange={(e) => parse(e.target.files[0])} />
      <p>{info}</p>
      <details>
        <summary>Review slide text ({slides.length})</summary>
        {slides.map((t, i) => (
          <article key={i}>
            <h4>Slide {i + 1}</h4>
            {t.boxes.length > 0 && (
              <div
                aria-label="Slide layout"
                style={{
                  position: "relative",
                  aspectRatio: t.ratio,
                  maxWidth: 760,
                  overflow: "hidden",
                  background: "#f3f3f3",
                }}
              >
                {t.boxes.map((b, j) =>
                  b.url ? (
                    <img key={j} src={b.url} style={b.style} alt="" loading="lazy" />
                  ) : (
                    <div key={j} style={b.style}>
                      {b.text}
                    </div>
                  ),
                )}
              </div>
            )}
            {sensitive.test(t.value) && (
              <strong>Potentially confidential text. Remove private details before importing.</strong>
            )}
            <textarea
              value={t.value}
              onChange={(e) => text(slides.map((v, j) => (i === j ? { ...v, value: e.target.value } : v)))}
            />
            <button
              onClick={() =>
                append({
                  kind: "About",
                  heading: "",
                  text: t.value,
                  disabled: true,
                })
              }
            >
              Add edited text as hidden section
            </button>
          </article>
        ))}
      </details>
      <label>
        Destination
        <select value={destination} onChange={(e) => selectFolder(e.target.value)}>
          {folders.slice(0, -2).map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </label>
      {upload && (
        <button disabled={busy || !chosen.length} onClick={save}>
          Upload {chosen.length} reviewed images
        </button>
      )}
      <div className="tools">
        {images.map((item) => (
          <label key={item.url}>
            <a href={item.url} target="_blank" rel="noreferrer">
              <img src={item.url} alt={item.file.name} loading="lazy" width="180" />
            </a>
            <input
              type="checkbox"
              disabled={busy}
              checked={chosen.includes(item)}
              onChange={(e) => pick(e.target.checked ? [...chosen, item] : chosen.filter((i) => i !== item))}
            />
            {item.file.name} · slides {item.pages.join(", ") || "unlinked"}
            {window.TextDetector && (
              <button type="button" onClick={() => inspect(item)}>
                Scan visible text
              </button>
            )}
            {scan[item.url] && (
              <span>
                {sensitive.test(scan[item.url]) ? "Check for sensitive content · " : ""}
                {scan[item.url]}
              </span>
            )}
          </label>
        ))}
      </div>
    </article>
  );
}
export function Library({ editable, choose, upload, active, replaceAsset, inUse }) {
  const [items, set] = useState([]),
    [folder, filter] = useState(""),
    [search, find] = useState(""),
    [info, say] = useState(""),
    [busy, wait] = useState(false);
  const load = () => api.get("/site/media").then((r) => set(r.data));
  useEffect(() => {
    load().catch((e) => say(message(e)));
  }, []);
  async function act(task) {
    wait(true);
    try {
      await task();
      await load();
      say("Saved");
    } catch (e) {
      say(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <article>
      <h3>Public media</h3>
      <p>
        Upload only reviewed public content. Select Videos for MP4 or Documents for PDF. Maximum 8 MB per
        upload.
      </p>
      <select value={folder} onChange={(e) => filter(e.target.value)}>
        <option value="">All folders</option>
        {folders.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
      <input placeholder="Search media" value={search} onChange={(e) => find(e.target.value)} />
      {upload && (
        <input
          disabled={busy}
          type="file"
          multiple
          accept={
            folder === "Videos"
              ? "video/mp4"
              : folder === "Documents"
                ? "application/pdf"
                : "image/png,image/jpeg,image/webp"
          }
          onChange={(e) => {
            const files = [...e.target.files];
            act(async () => {
              for (const f of files) await send(f, folder || "Homepage", say);
            });
          }}
        />
      )}
      <p>{info}</p>
      {items
        .filter(
          (m) =>
            (!folder || folder === m.folder) &&
            (m.name + " " + m.alt).toLowerCase().includes(search.toLowerCase()),
        )
        .map((m) => (
          <article key={m._id}>
            {m.kind === "video" ? (
              <video controls width="240" src={m.url} />
            ) : m.kind === "document" ? (
              <a href={m.url} target="_blank" rel="noreferrer">
                Preview PDF
              </a>
            ) : (
              <img src={m.url} alt={m.alt} width="180" loading="lazy" />
            )}
            {["name", "alt"].map((k) => (
              <label key={k}>
                {k}
                <input
                  disabled={!upload}
                  value={m[k] || ""}
                  onChange={(e) => set(items.map((t) => (t === m ? { ...t, [k]: e.target.value } : t)))}
                />
              </label>
            ))}
            {upload && (
              <>
                <button onClick={() => act(() => api.put("/site/media/" + m._id, m))}>Save details</button>
                {inUse(m.url) && (
                  <label>
                    Replace in editor
                    <input
                      type="file"
                      disabled={busy}
                      accept={
                        m.kind === "document"
                          ? "application/pdf"
                          : m.kind === "video"
                            ? "video/mp4"
                            : "image/jpeg,image/png,image/webp"
                      }
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (!file) return;
                        act(async () => {
                          const { data } = await send(file, m.folder, say);
                          replaceAsset(m.url, data.url);
                        });
                      }}
                    />
                  </label>
                )}
                <button
                  disabled={busy || inUse(m.url)}
                  onClick={() =>
                    confirm("Permanently delete this unused media from storage?") &&
                    act(() => api.put("/site/media/" + m._id, { ...m, archived: true }))
                  }
                >
                  Delete
                </button>
              </>
            )}
            {editable && (m.kind === "image"
              ? ["logo", "favicon", "portfolio", ...(active ? ["section"] : [])]
              : active
                ? [m.kind]
                : []
            ).map((k) => (
              <button key={k} onClick={() => choose(m, k)}>
                Use for {k}
              </button>
            ))}
          </article>
        ))}
    </article>
  );
}
