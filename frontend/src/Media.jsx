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
  "Models",
];
const message = (e) => e.response?.data?.message || e.message;
async function send(file, folder, say) {
  // Re-encode pixels so EXIF, GPS and embedded previews never enter the public library.
  if (["Documents", "Videos","Models"].includes(folder)) {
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
    [chosenSlides, selectSlides] = useState([]),
    [info, say] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => () => images.forEach((i) => URL.revokeObjectURL(i.url)), [images]);
  async function parse(file) {
    if (!file) return;
    if (!/\.pptx$/i.test(file.name) || file.size > 50 * 1024 ** 2) {
      say("Choose a PPTX file no larger than 50 MB. Convert legacy PPT files to PPTX first.");
      return;
    }
    wait(true);
    result({});
    pick([]);
    set([]);
    text([]);
    try {
      const data = readSlides(await unpack(file));
      const seenText = new Map();
      const reviewedSlides = data.slides.map((slide, index) => {
        const normalized = slide.value.toLowerCase().replace(/\s+/g, " ").trim();
        const duplicateOf = normalized && seenText.get(normalized) ? seenText.get(normalized) : "";
        if (normalized && !duplicateOf) seenText.set(normalized, index + 1);
        return { ...slide, duplicateOf };
      });
      text(reviewedSlides);
      selectSlides(reviewedSlides.map((_, index) => index));
      const seen = new Map();
      const unique = [];
      for (const item of data.images) {
        const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await item.file.arrayBuffer()))).map(byte => byte.toString(16).padStart(2, "0")).join("");
        const duplicateOf = seen.get(digest) || "";
        if (!duplicateOf) seen.set(digest, item.file.name);
        unique.push({ ...item, duplicateOf });
      }
      set(unique);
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
      const folder = destination === "Services" ? "Services" : destination === "Portfolio" ? "Portfolio" : "Homepage";
      for (const [index, item] of chosen.entries()) {
        const { data: media } = await send(item.file, folder, (progress) => say(`Uploading ${index + 1}/${chosen.length}: ${progress}`));
        if (destination !== "Media only") {
          const slideIndex = item.pages.map((n) => n - 1).find((n) => chosenSlides.includes(n));
          const related = slideIndex == null ? null : slides[slideIndex];
          const title = related?.value?.trim().split(/\n|\.|\?|!/).find(Boolean)?.trim().slice(0, 120) || item.file.name.replace(/\.[^.]+$/, "");
          append({ kind: destination === "Portfolio" ? "Portfolio" : destination === "Services" ? "Product" : "Image and Text", heading: title, text: related?.value?.slice(0, 3000) || "", image: media.url, alt: title, category: destination === "Services" ? "Imported" : undefined, disabled: true });
        }
      }
      pick([]);
      say(destination === "Media only" ? "Reviewed images uploaded to the media library." : `Added ${chosen.length} reviewed image(s) as hidden draft content. Review and publish manually.`);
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
        screenshots. Only upload approved public images. Embedded metadata is removed. PPTX files are supported; convert legacy PPT files to PPTX before importing.
      </p>
      <input type="file" disabled={busy} accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" onChange={(e) => parse(e.target.files[0])} />
      <p role="status" aria-live="polite">{busy && !info ? "Reading presentation…" : info}</p>
      <details>
        <summary>Review slide text ({slides.length})</summary>
        <button type="button" onClick={() => selectSlides(slides.map((_, i) => i))}>Select all slides</button>
        <button type="button" onClick={() => selectSlides([])}>Clear slide selection</button>
        <button type="button" disabled={!chosenSlides.length} onClick={() => chosenSlides.forEach((i) => append({ kind: "About", heading: slides[i].value.trim().split(/\n|\.|\?|!/).find(Boolean)?.trim().slice(0, 120) || `Slide ${i + 1}`, text: slides[i].value, disabled: true }))}>Add selected slides as hidden sections</button>
        {slides.map((t, i) => (
          <article key={i}>
            <h4>Slide {i + 1}</h4>
            <label><input type="checkbox" checked={chosenSlides.includes(i)} onChange={(e) => selectSlides(e.target.checked ? [...chosenSlides, i] : chosenSlides.filter((n) => n !== i))} /> Include slide {i + 1} {t.duplicateOf && `(duplicate text of slide ${t.duplicateOf})`}</label>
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
            <button disabled={!t.value.trim()} onClick={() => {
              const heading = t.value.trim().split(/\n|\.|\?|!/).find(Boolean)?.trim().slice(0, 120);
              if (!heading) return;
              append({ kind: "Product", heading, text: t.value.trim().slice(0, 3000), category: "Imported", disabled: true });
            }}>Add as hidden draft service</button>
          </article>
        ))}
      </details>
      <label>
        Import destination
        <select value={destination} onChange={(e) => selectFolder(e.target.value)}>
          <option>Portfolio</option><option>Services</option><option>Website sections</option><option>Media only</option>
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
              checked={chosen.includes(item)}
              disabled={busy || !!item.duplicateOf}
              onChange={(e) => pick(e.target.checked ? [...chosen, item] : chosen.filter((i) => i !== item))}
            />
            {item.file.name} · slides {item.pages.join(", ") || "unlinked"}{item.duplicateOf && ` · duplicate of ${item.duplicateOf}`}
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
export function Library({ editable, choose, upload, active, replaceAsset, inUse, preferredTarget = "logo" }) {
  const [retry,retryWith]=useState(null);
  const [items, set] = useState([]),
    [folder, filter] = useState(""),
    [kind, filterKind] = useState(""),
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
  function uploadBatch(files,destination){
    retryWith(null);
    act(async()=>{
      for(const [i,f] of files.entries()){
        try{await send(f,destination,progress=>say(f.name+" · "+(i+1)+"/"+files.length+" · "+progress))}
        catch(error){retryWith({files:files.slice(i),destination});throw error}
      }
    });
  }
  return (
    <article>
      {retry && <button disabled={busy} onClick={()=>uploadBatch(retry.files,retry.destination)}>Retry remaining uploads</button>}
      <h3>Public media</h3>
      <p>
        {preferredTarget ? `Select media for ${preferredTarget}. ` : ""}Upload only reviewed public content. Select Videos for MP4 or Documents for PDF. Maximum 8 MB per
        upload.
      </p>
      <select value={folder} onChange={(e) => filter(e.target.value)}>
        <option value="">All folders</option>
        {folders.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
      <label>File type<select value={kind} onChange={(e) => filterKind(e.target.value)}><option value="">All media types</option><option value="image">Images</option><option value="video">Videos</option><option value="document">PDF documents</option><option value="model">GLB models</option></select></label>
      <input placeholder="Search media" value={search} onChange={(e) => find(e.target.value)} />
      {upload && (
        <input
          disabled={busy}
          type="file"
          multiple
          accept={
            folder==="Models"?".glb,model/gltf-binary":folder === "Videos"
              ? "video/mp4"
              : folder === "Documents"
                ? "application/pdf"
                : "image/png,image/jpeg,image/webp"
          }
          onChange={(e) => {
            const files = [...e.target.files];
            e.target.value = "";
            uploadBatch(files,folder||"Homepage");
          }}
        />
      )}
      <p>{info}</p>
      {items
        .filter(
          (m) =>
            (!folder || folder === m.folder) && (!kind || kind === m.kind) &&
            (m.name + " " + m.alt).toLowerCase().includes(search.toLowerCase()),
        )
        .map((m) => (
          <article key={m._id}>
            <small>{inUse(m.url) ? "Used by current website content; deletion locked." : "Not currently used by website content."}{items.some((other) => other._id !== m._id && other.kind === m.kind && (other.url === m.url || (other.name || "").toLowerCase() === (m.name || "").toLowerCase())) && " Possible duplicate; review before publishing."}</small>
            {m.kind === "video" ? (
              <video controls preload="none" width="240" src={m.url} />
            ) : ["model","document"].includes(m.kind) ? (
              <a href={m.url} target="_blank" rel="noreferrer">
                {m.kind==="model"?"Download GLB":"Preview PDF"}
              </a>
            ) : (
              <img src={m.url} alt={m.alt} width="180" loading="lazy" />
            )}
            {["name", "alt","caption"].map((k) => (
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
                        m.kind==="model"?".glb":m.kind === "document"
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
            ? ["logo","loginLogo", "mobileLogo", "heroLogo", "footerLogo", "favicon", "portfolio", "seoImage", ...(active ? ["section"] : []), ...(active?.kind==="Hero"?["mobileImage"]:[]),...(active?.kind==="Materials"?active.text.split("\n").filter(Boolean).slice(0,8).map((_,i)=>"sample"+i):[]), ...(["Portfolio","Product","Hero","Simulator","Tour","Comparison"].includes(active?.kind)?["beforeImage","extraImage","extraImage2"]:[])]
              : m.kind==="model" ? (active?.kind==="Hero"?["model"]:[]) : active
                ? [m.kind, ...(m.kind==="video" && ["Portfolio","Product"].includes(active.kind)?["extraVideo"]:[])]
                : []
            ).sort((a,b) => a === preferredTarget ? -1 : b === preferredTarget ? 1 : 0).map((k) => (
              <button key={k} onClick={() => choose(m, k)}>
                Use for {k}
              </button>
            ))}
          </article>
        ))}
    </article>
  );
}
