import React, { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { area } from "../../backend/utils/area.mjs";
import { erpApi as api } from "./services/api";
import { useAuth } from "./context/session";
import { zipSync, strToU8 } from "fflate";

export function Downloads({ rows, title, site, logo, total }) {
  const [note, setNote] = useState("");
  async function pdf() {
    setNote("Preparing PDF…");
    try {
      const { download } = await import("./pdf");
      const missing = await download(rows, title, site, logo, total);
      setNote(missing ? missing + " images could not be included" : "");
    } catch {
      setNote("PDF failed. Use Print to save a copy.");
    }
  }
  function save(excel) {
    const data = [Object.keys(rows[0]), ...rows.map(Object.values)];
    // XML 1.0 excludes these control characters from spreadsheet cells.
    // eslint-disable-next-line no-control-regex
    const clean = (v) => String(v ?? "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
    const xml = (v) => clean(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;");
    const ns = "http://schemas.openxmlformats.org/";
    const rel = (type, path) =>
      strToU8(
        `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/${type}" Target="${path}"/></Relationships>`,
      );
    const file = excel
      ? zipSync({
          "[Content_Types].xml": strToU8(
            `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/sheet.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
          ),
          "_rels/.rels": rel("officeDocument", "xl/workbook.xml"),
          "xl/workbook.xml": strToU8(
            `<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>`,
          ),
          "xl/_rels/workbook.xml.rels": rel("worksheet", "sheet.xml"),
          "xl/sheet.xml": strToU8(
            `<worksheet xmlns="${ns}spreadsheetml/2006/main"><sheetData>${data.map((row) => "<row>" + row.map((v) => '<c t="inlineStr"><is><t>' + xml(v) + "</t></is></c>").join("") + "</row>").join("")}</sheetData></worksheet>`,
          ),
        })
      : "\ufeff" +
        data
          .map((row) =>
            row
              .map(
                (v) =>
                  '"' +
                  clean(v)
                    .replace(/^(?=\s*[+=@-])/, "'")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(","),
          )
          .join("\r\n");
    const a = document.createElement("a");
    a.download = title + (excel ? ".xlsx" : ".csv");
    a.href = URL.createObjectURL(new Blob([file]));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return rows.length > 0 ? (
    <div className="tools">
      <button onClick={() => save(false)}>CSV</button>
      <button onClick={() => save(true)}>Excel</button>
      <button disabled={note === "Preparing PDF…"} onClick={pdf}>
        Download PDF
      </button>
      <button onClick={() => window.print()}>Print</button>
      <span>{note}</span>
    </div>
  ) : null;
}
const done = (s) => ["completed", "verified"].includes(s.workStatus);
const measured = (s) => ["approved", "submitted"].includes(s.recceStatus);
const safe = (rows) => {
  try {
    return area(rows);
  } catch {
    return "—";
  }
};
const blank = () => ({ date: new Date().toLocaleDateString("sv-SE"), width: "", height: "", quantity: 1 });
const feet = (r, k) => r[k] + (Number(r[k + "Inches"]) ? " ft " + r[k + "Inches"] + " in" : "");
function report(s, rows = s.measurements || []) {
  return (rows.length ? rows : [{}]).map((r) => ({
    Client: s.client?.companyName,
    Project: s.project?.name,
    Outlet: s.name,
    Code: s.code || s.outletId,
    Location: s.location?.name,
    State: s.state,
    District: s.district,
    Employee: r.employee || s.assignedEmployee?.name,
    Date: r.date,
    Recce: s.recceStatus,
    Installation: s.workStatus,
    Measurement: r.name,
    Width: r.width && feet(r, "width"),
    Height: r.height && feet(r, "height"),
    Quantity: r.quantity,
    Area: r.width ? safe([r]) : "",
    Remarks: r.remarks,
  }));
}
export default function Field() {
  const [params, set] = useSearchParams(),
    [data, update] = useState(),
    [error, fail] = useState(""),
    [filters, filter] = useState({});
  const selected = params.get("site") || "",
    projectId = params.get("project") || "";
  const scope = selected
    ? "site=" + encodeURIComponent(selected)
    : projectId
      ? "project=" + encodeURIComponent(projectId)
      : "";
  const load = useCallback(
    async (signal) => {
      const res = await api.get("/field?summary=1&" + scope, { signal });
      update({ ...res.data, scope });
      fail("");
    },
    [scope],
  );
  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve()
      .then(() => load(controller.signal))
      .catch(() => {
        if (!controller.signal.aborted) fail("Unable to load assigned sites");
      });
    return () => controller.abort();
  }, [load]);
  if (!data || data.scope !== scope) return <p>{error || "Loading sites…"}</p>;
  const current = data.sites.find((s) => s._id === params.get("site"));
  if (current)
    return (
      <Site
        key={current._id + "-" + current.revision}
        site={current}
        load={load}
        back={() => set(current.project ? { project: current.project._id } : {})}
      />
    );
  const project = data.projects.find((p) => p._id === params.get("project"));
  const all = data.sites.filter((s) => !project || s.project?._id === project._id);
  const complete = all.filter(done).length,
    count = all.filter(measured).length;
  const group = params.get("group");
  const sites = all.filter(
    (s) =>
      (!group ||
        {
          "Pending Recce": !measured(s),
          "Completed Recce": measured(s),
          "Pending installation": !done(s),
          "Completed installation": done(s),
        }[group]) &&
      Object.entries(filters).every(
        ([k, v]) =>
          !v ||
          String(
            {
              Client: s.client?.companyName,
              Project: s.project?.name,
              Location: s.location?.name,
              Outlet: s.name,
              Employee: s.assignedEmployee?.name,
              State: s.state,
              District: s.district,
              Status: s.recceStatus || "draft",
            }[k] || "",
          )
            .toLowerCase()
            .includes(v.toLowerCase()),
      ),
  );
  const shown = sites
    .map((s) => ({
      ...s,
      measurements: (s.measurements || []).filter(
        (m) =>
          (!params.get("from") || m.date >= params.get("from")) &&
          (!params.get("to") || m.date <= params.get("to")),
      ),
    }))
    .filter((s) => s.measurements.length || (!params.get("from") && !params.get("to")));
  return (
    <section className="agency">
      <h2>{project?.name || "Projects & Recce"}</h2>
      <div className="tools">
        <button
          onClick={() => {
            set({});
            filter({});
          }}
        >
          All sites
        </button>
        {data.projects.map((p) => (
          <button key={p._id} onClick={() => set({ project: p._id })}>
            {p.name} · {p.total} ft²
          </button>
        ))}
      </div>
      <p>
        {all.length} outlets · {count} measured · {all.length - count} pending Recce · {complete} installed ·{" "}
        {all.length - complete} pending installation ·{" "}
        {all.length ? Math.round((100 * complete) / all.length) : 0}% complete
      </p>
      <div className="tools">
        {["Client", "Project", "Location", "Outlet", "Employee", "State", "District", "Status"].map((k) => (
          <input
            key={k}
            placeholder={k}
            value={filters[k] || ""}
            onChange={(e) => filter({ ...filters, [k]: e.target.value })}
          />
        ))}
        {["from", "to"].map((k) => (
          <label key={k}>
            {k}
            <input
              type="date"
              value={params.get(k) || ""}
              onChange={(e) => set({ ...Object.fromEntries(params), [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <h3>
        {group} · {shown.length} outlets · {safe(shown.flatMap((s) => s.measurements))} sq ft
      </h3>
      <details>
        <summary>Client and project report</summary>
        <Downloads
          title="Projects"
          rows={data.projects
            .filter((p) => !project || p._id === project._id)
            .map((p) => {
              const list = data.sites.filter((s) => s.project?._id === p._id);
              return {
                Client: p.client?.companyName,
                Project: p.name,
                Outlets: list.length,
                Measured: list.filter(measured).length,
                Installed: list.filter(done).length,
                Area: p.total,
              };
            })}
        />
      </details>
      <Downloads
        total={safe(shown.flatMap((s) => s.measurements))}
        rows={shown.flatMap((s) => report(s))}
        title="Recce"
      />
      {shown.map((s) => (
        <article key={s._id}>
          <button onClick={() => set({ site: s._id })}>{s.name} ↗</button> {s.client?.companyName} ·{" "}
          {s.project?.name} · {s.location?.name || s.city} · {s.assignedEmployee?.name} ·{" "}
          {s.recceStatus || "draft"} · {s.workStatus} · <b>{safe(s.measurements)} sq ft</b>
        </article>
      ))}
    </section>
  );
}
function Site({ site: s, load, back }) {
  const { user } = useAuth(),
    manager = user.role !== "employee";
  const [tab, show] = useState("Recce Measurements"),
    [rows, set] = useState(s.measurements?.length ? s.measurements : [blank()]),
    [edit, select] = useState(s.measurements?.length ? -1 : 0),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [quotes, list] = useState([]),
    [rates, price] = useState({}),
    [logo, brand] = useState("");
  const url = "/field/" + s._id,
    locked = busy || (!manager && s.recceStatus && s.recceStatus !== "draft");
  useEffect(() => {
    api
      .get("/site")
      .then((r) => brand(r.data?.logo))
      .catch(() => {});
  }, []);
  async function perform(task) {
    if (busy) return;
    wait(true);
    say("Saving…");
    try {
      await task();
      say("Saved");
    } catch (e) {
      say(e.response?.data?.message || e.message);
    } finally {
      wait(false);
    }
  }
  const save = (status) =>
    perform(async () => {
      if (safe(rows) === "—") throw Error("Check positive dimensions, inches below 12 and whole quantities");
      await api.put(url, { rows, status, revision: s.revision || 0 });
      await load();
    });
  const r = rows[edit];
  function input(k, label, type = "text") {
    return (
      <label>
        {label}
        <input
          type={type}
          min="0"
          step={k === "quantity" ? 1 : "any"}
          inputMode={type === "number" ? "decimal" : undefined}
          value={r[k] ?? ""}
          onChange={(e) => set(rows.map((line, i) => (i === edit ? { ...line, [k]: e.target.value } : line)))}
        />
      </label>
    );
  }
  const readQuotes = () => api.get(url + "/quotes").then((r) => list(r.data));
  return (
    <section className="agency">
      <div className="tools">
        <button onClick={back}>← Projects</button>
        {[
          "Outlet Overview",
          "Recce Measurements",
          "Linked Project",
          "Work Orders",
          "Installation",
          "Photos",
          "Activity History",
          ...(manager ? ["Quotation"] : []),
        ].map((t) => (
          <button
            key={t}
            aria-pressed={t === tab}
            onClick={() => {
              show(t);
              if (t === "Quotation") readQuotes().catch(() => say("Cannot load quotes"));
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {logo && <img src={logo} alt="Limelight" width="90" />}
      <h4>LIMELIGHT ADVERTISING & MARKETING NETWORK</h4>
      <h2>
        {s.name} · {s.code || s.outletId}
      </h2>
      <p>
        {s.client?.companyName} / {s.project?.name} / {s.location?.name} · {s.address} {s.city} {s.state}{" "}
        {s.pin}
      </p>
      <p>
        {s.assignedEmployee?.name} · Recce {s.recceStatus || "draft"} ·{" "}
        {s.revision ? "Saved revision " + s.revision : ""}
      </p>
      <strong role="status">{msg}</strong>
      {tab === "Outlet Overview" && (
        <article>
          {s.contactPerson} {s.phone} · {s.remarks}{" "}
          {/^https:\/\//.test(s.maps) && <a href={s.maps}>View map ↗</a>}
        </article>
      )}
      {tab === "Linked Project" && <article><h3>{s.project?.name || "No linked project"}</h3><p>{s.client?.companyName || ""}</p>{s.project?._id && <a href={"/projects?search=" + encodeURIComponent(s.name)}>Open projects ↗</a>}</article>}
      {tab === "Work Orders" &&
        s.orders.map((o) => (
          <article key={o._id}>
            {o.workOrderNo} · {o.projectName} · {o.status}
          </article>
        ))}
      {tab === "Installation" && (
        <p>
          {s.workStatus} · {s.installationDate?.slice(0, 10)} {s.completionDate?.slice(0, 10)}{" "}
          <a href="/work-orders">Open work orders for installation proof →</a>
        </p>
      )}
      {tab === "Activity History" &&
        s.history?.map((h) => (
          <p key={h._id}>
            {h.action} · {h.by} · {new Date(h.at).toLocaleString()}
          </p>
        ))}
      {tab === "Photos" && (
        <label>
          Upload site photograph
          <input
            disabled={busy}
            type="file"
            accept="image/jpeg,image/webp,image/png"
            onChange={(e) => {
              const file = e.target.files[0];
              if (file)
                perform(async () => {
                  await api.postForm(url + "/photos", { file });
                  await load();
                });
            }}
          />
        </label>
      )}
      {tab === "Recce Measurements" && (
        <>
          <h3>Recce Measurements · {s.name}</h3>
          {r && !locked && (
            <article className="tools">
              {input("name", "Measurement name")}
              {input("width", "Width (feet)", "number")}
              {input("height", "Height (feet)", "number")}
              <output aria-live="polite">Square feet · {safe([r])}</output>
              <details>
                <summary>Optional legacy details</summary>
                {input("quantity", "Quantity", "number")}
                {input("widthInches", "Extra width (in)", "number")}
                {input("heightInches", "Extra height (in)", "number")}
                {input("name", "Measurement name")}
                {input("branding", "Branding type")}
                {input("date", "Recce date", "date")}
                {input("remarks", "Remarks")}
              </details>
            </article>
          )}
          <div className="scroll">
            <table>
              <thead>
                <tr>
      {[
                    "#",
                    "Measurement",
                    "Width ft",
                    "Height ft",
                    "Qty",
                    "Sq ft",
                    "Employee / date",
                    "Remarks",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((m, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>
                      {m.name} {m.branding}
                    </td>
                    <td>{feet(m, "width")}</td>
                    <td>{feet(m, "height")}</td>
                    <td>{m.quantity || 1}</td>
                    <td>{safe([m])}</td>
                    <td>
                      {m.employee || user.name} {m.date}
                    </td>
                    <td>{m.remarks}</td>
                    <td>
                      {!locked && (
                        <>
                          <button onClick={() => select(i)}>Edit</button>
                          <button
                            onClick={() => {
                              if (confirm("Remove measurement from this draft?")) {
                                set(rows.filter((_, j) => i !== j));
                                select(-1);
                              }
                            }}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h2>Grand total · {safe(rows)} sq ft</h2>
          {!locked && (
            <div className="tools">
              <button
                onClick={() => {
                  select(rows.length);
                  set([...rows, blank()]);
                }}
              >
                {rows.length ? "Add another measurement" : "Add measurement"}
              </button>
              <button onClick={() => save("draft")}>Save draft</button>
              <button onClick={() => save("submitted")}>Submit for review</button>
              {manager && <button onClick={() => save("approved")}>Approve Recce</button>}
            </div>
          )}
          <Downloads site={s} logo={logo} total={safe(rows)} title="Measurements" rows={report(s, rows)} />
          <p>Signature __________________</p>
        </>
      )}
      {["Recce Measurements", "Photos"].includes(tab) &&
        s.photos?.map((url) => <img width="230" key={url} src={url} alt="Site" />)}
      {tab === "Quotation" && manager && (
        <>
          <h3>Import saved measurements · {s.total} sq ft</h3>
          {s.measurements?.map((m) => (
            <label key={m._id}>
              {m.name || m.branding} · {m.total} sq ft · ₹ / sq ft
              <input
                type="number"
                min="0"
                step=".01"
                onChange={(e) => price({ ...rates, [m._id]: e.target.value })}
              />
            </label>
          ))}
          <button
            disabled={busy || !s.measurements?.length}
            onClick={() =>
              perform(async () => {
                await api.post(url + "/quotes", { rates, revision: s.revision });
                await readQuotes();
              })
            }
          >
            Finalize quotation
          </button>
          {quotes.map((q) => (
            <article key={q._id}>
              {q.client} · {q.project} · {q.name} · {q.area} sq ft · ₹{q.total}
              {q.lines.map((m) => (
                <p key={m._id}>
                  {m.name} {m.total} × ₹{m.rate} = ₹{m.amount}
                </p>
              ))}
              <Downloads
                title="Quotation"
                rows={q.lines.map((m) => ({
                  Client: q.client,
                  Project: q.project,
                  Outlet: q.name,
                  Measurement: m.name,
                  Branding: m.branding,
                  Area: m.total,
                  Rate: m.rate,
                  Amount: m.amount,
                  Total: q.total,
                }))}
              />
            </article>
          ))}
        </>
      )}
    </section>
  );
}
