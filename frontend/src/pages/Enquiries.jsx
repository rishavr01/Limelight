import React, { useEffect, useState } from "react";
import { erpApi } from "../services/api";
import { Downloads } from "../Downloads";

const msg = (e) => e.response?.data?.message || e.message;

const stages = [
  "New",
  "Assigned",
  "Contacted",
  "Recce Required",
  "Recce Scheduled",
  "Recce Completed",
  "Quotation Prepared",
  "Quotation Sent",
  "Approved",
  "Rejected",
  "Closed",
];

export default function Enquiries() {
  const apiClient = erpApi;
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [rows, list] = useState([]),
    [people, staff] = useState([]),
    [clients, companies] = useState([]),
    [status, filter] = useState(new URLSearchParams(location.search).get("status") || ""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const load = () => apiClient.get("/site/enquiries").then((r) => list(r.data));
  useEffect(() => {
    load().catch((e) => fail(msg(e))).finally(() => setLoading(false));
    for (const [key, set] of [["employees", staff], ["clients", companies]])
      erpApi
        .get("/records/" + key + "?limit=100")
        .then(async (r) => {
          const data = r.data.data;
          for (let page = 2; page <= r.data.pagination.pages; page++)
            data.push(...(await apiClient.get("/records/" + key + "?limit=100&page=" + page)).data.data);
          set(data);
        })
        .catch((e) => fail(msg(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function save(row, convert) {
    wait(true);
    fail("");
    try {
      const url = "/site/enquiries/" + row._id;
      if (convert === "estimate") await apiClient.post(url + "/estimate", { rate: row.rate });
      else if (convert) await apiClient.post(url + "/convert", { client: row.client });
      else await apiClient.put(url, row);
      await load();
    } catch (e) {
      fail(msg(e));
    } finally {
      wait(false);
    }
  }
  const shown = rows.filter(
    (r) =>
      (!status || r.status === status) &&
      [r.customer, r.company, r.mobile, r.service, r.outlet, r.city]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <section className="agency">
      <h2>ERP enquiries · {shown.length}</h2>
      <input
        type="search"
        aria-label="Search enquiries"
        placeholder="Customer, phone or outlet"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {loading ? <p>Loading enquiries…</p> : !error && !shown.length && <p>No matching enquiries.</p>}
      <select aria-label="Enquiry status" value={status} onChange={(e) => filter(e.target.value)}>
        <option value="">All statuses</option>
        {[...stages, "Converted"].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      <p>{error}</p>
      <Downloads
        title="Enquiries"
        rows={shown.map((r) =>
          Object.fromEntries(
            "customer company mobile email service status location outlet material area description expected budget"
              .split(" ")
              .map((k) => [k, r[k]]),
          ),
        )}
      />
      {shown.map((r) => {
        const set = (v) => list(rows.map((t) => (t === r ? v : t)));
        return (
          <article key={r._id}>
            <h3>
              {r.customer} · {r.service} · {r.status}
            </h3>
            <p>
              {[r.company, r.mobile, r.email, r.state, r.city, r.location, r.outlet, r.material, r.expected, r.budget && "Budget ₹" + r.budget]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p>
              {r.description} {r.area && r.area + " sq ft"}
            </p>
            {r.image && <a href={r.image}>Reference attachment ↗</a>}
            {r.status !== "Converted" && (
              <>
                <select value={r.status} onChange={(e) => set({ ...r, status: e.target.value })}>
                  {stages.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <select
                  value={r.assigned || ""}
                  onChange={(e) => set({ ...r, assigned: e.target.value })}
                >
                  <option value="">Assign employee</option>
                  {people
                    .filter((p) => p.role === "employee")
                    .map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name}
                      </option>
                    ))}
                </select>
                <details>
                  <summary>Recce and follow-up</summary>
                  <label>
                    Notes
                    <textarea
                      rows="3"
                      value={r.notes || ""}
                      onChange={(e) => set({ ...r, notes: e.target.value })}
                    />
                  </label>
                  <label>
                    Follow-up date
                    <input
                      type="date"
                      value={r.followUp?.slice(0, 10) || ""}
                      onChange={(e) => set({ ...r, followUp: e.target.value || null })}
                    />
                  </label>
                  <label>
                    Recce date
                    <input
                      type="date"
                      value={r.recceDate?.slice(0, 10) || ""}
                      onChange={(e) => set({ ...r, recceDate: e.target.value || null })}
                    />
                  </label>
                </details>
                <button disabled={busy} onClick={() => save(r)}>
                  Save
                </button>
                {r.status === "Approved" && (
                  <>
                    <select value={r.client || ""} onChange={(e) => set({ ...r, client: e.target.value })}>
                      <option value="">Create new client</option>
                      {clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.companyName}
                        </option>
                      ))}
                    </select>
                    <button disabled={busy} onClick={() => save(r, true)}>
                      Convert approval to project &amp; work order
                    </button>
                  </>
                )}
              </>
            )}
            {r.status !== "Converted" && (
              <details>
                <summary>Prepare quotation</summary>
                <label>
                  Rate per {r.area ? "sq ft" : "unit"} (₹)
                  <input
                    type="number"
                    step=".01"
                    min="0"
                    value={r.rate || ""}
                    onChange={(e) => set({ ...r, rate: e.target.value })}
                  />
                </label>
                <button disabled={!r.rate || busy} onClick={() => save(r, "estimate")}>
                  Finalize estimate
                </button>
              </details>
            )}
            {r.estimates?.map((q, i) => (
              <div key={i}>
                {q.date} · ₹{q.amount}
                <Downloads title="Quotation" rows={[q]} />
              </div>
            ))}
            {r.project && <a href={"/recce?project=" + r.project}>View project →</a>}
          </article>
        );
      })}
    </section>
  );
}