import React, { useEffect, useState, useRef } from "react";
import { useAuth } from "./context/session";
import api, { erpApi, websiteApi } from "./services/api";
import { Downloads } from "./Field";
import { area } from "../../backend/utils/area.mjs";
const Importer = React.lazy(() => import("./Media").then(m => ({ default: m.Importer })));
const Library = React.lazy(() => import("./Media").then(m => ({ default: m.Library })));
import { Preview, Comparison } from "./Preview";
const kinds = [
  "Custom",
  "Hero",
  "About",
  "Experience",
  "Services",
  "Product",
  "Portfolio",
  "Clients",
  "Machinery",
  "Workshop",
  "Coverage",
  "Why us",
  "Testimonials",
  "Quotation",
  "Contact",
  "Footer",
];
const services =
  "Outdoor Advertising|Hoardings|Corporate Branding|Digital Marketing|Event Management|Printing|Signage|ACP Boards|LED Boards|Wall Painting|In-shop Branding|Pole Kiosks|Retailer Gates|Welcome Gates|3D Letter Boards|2D Letter Boards|Solvent Printing|Eco Solvent Printing|CO2 Laser Cutting|CNC Router|Retail Branding".split(
    "|",
  );
const initial = {
  name: "LIMELIGHT ADVERTISING & MARKETING NETWORK",
  logo: "",
  logoHeight: 60,
  productTitle: "Products",
  allLabel: "All",
  closeLabel: "Close ×",
  previousLabel: "Previous",
  nextLabel: "Next",
  favicon: "",
  color: "#8c2939",
  background: "#faf7f1",
  font: "Arial",
  title: "Limelight Advertising · Bihar & Jharkhand",
  description: "Outdoor advertising, printing and retail branding in Bihar and Jharkhand.",
  menuLabel: "Menu",
  floatingLabel: "",
  portfolioTitle: "Portfolio",
  portfolioEmpty: "Contact us for project examples ↗",
  clientTitle: "Our clients",
  employeeLogin: "Employee login",
  websiteLogin: "Website admin",
  mapLabel: "Google Maps ↗",
  socialLabel: "Social ↗",
  whatsapp: "",
  maps: "",
  social: "",
  navigation: "About /about\nServices /services\nPortfolio /portfolio\nContact /contact",
  speed: 600,
  effect: "rise",
  mobile: "stack",
  sections: [
    {
      kind: "Hero",
      heading: "Your brand in the streets of Bihar & Jharkhand.",
      text: "From the first site measurement to the final installation. Outdoor advertising, print and retail branding from Bhagalpur.",
      button: "Request a quotation ↗",
      href: "/request-quote",
    },
    {
      kind: "About",
      heading: "Based in Bhagalpur",
      text: "LIMELIGHT ADVERTISING & MARKETING NETWORK brings design, fabrication, printing and installation together for advertising campaigns across two states.",
    },
    { kind: "Experience", heading: "22+", text: "Years in advertising" },
    { kind: "Services", heading: "What we do", text: services.join("\n") },
    {
      kind: "Workshop",
      heading: "Our workshop",
      text: "Swami Vivekanand Path, Opposite Rajbir Sarda Complex, Bhagalpur, Bihar – 812002",
    },
    { kind: "Coverage", heading: "Operational area", text: "Bihar and Jharkhand" },
    {
      kind: "Why us",
      heading: "One team from survey to installation",
      text: "Plan signage, print and on-site branding together for each outlet.",
    },
    { kind: "Quotation", heading: "Tell us about your project", text: "" },
    {
      kind: "Contact",
      heading: "Head office",
      text: "D. Lal Market, Budhanath Chowk, Bhagalpur, Bihar – 812001",
    },
    { kind: "Footer", heading: "LIMELIGHT", text: "Advertising & Marketing Network" },
  ],
};
const pages = {
  "/about": ["About", "Experience", "Workshop", "Machinery", "Coverage", "Why us"],
  "/services": ["Services", "Product", "Machinery"],
  "/portfolio": ["Portfolio", "Clients", "Testimonials"],
  "/contact": ["Contact", "Workshop", "Coverage"],
  "/request-quote": ["Quotation"],
};
const msg = (e) => e.response?.data?.message || e.message;
const safeLink = (v) => (/^(https:\/\/|\/(?![/\\])|#)/.test(v || "") ? v : "/");
function QuoteForm({ options, preview, section, query }) {
  const submission = useRef(null);
  const [estimate, set] = useState({}),
    [notice, say] = useState(""),
    [busy, wait] = useState(false);
  let total = "—";
  try {
    total = area([estimate]);
  } catch {
    /* incomplete */
  }
  async function submit(e) {
    e.preventDefault();
    if (preview) return;
    const form = e.currentTarget;
    wait(true);
    try {
      const body = new FormData(form);
      submission.current ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
      body.set("submissionId", submission.current);
      await api.postForm("/site/enquiries", body);
      submission.current = null;
      form.reset();
      set({});
      say("Thank you. Your request has been received.");
    } catch (e) {
      say(msg(e));
    } finally {
      wait(false);
    }
  }
  return (
    <form className="quote" onSubmit={submit}>
      {Object.entries({
        customer: "Customer name",
        company: "Company",
        mobile: "Mobile number",
        email: "Email",
        service: "Service category",
        state: "State",
        city: "City",
        location: "Location",
        outlet: "Outlet name",
        width: "Width (feet)",
        height: "Height (feet)",
        quantity: "Quantity",
        expected: "Expected completion",
        description: "Project description",
        file: "Reference image",
      }).map(([k, label]) => (
        <label key={k}>
          {section["label_" + k] || label}
          {k === "service" ? (
            <select required name={k} defaultValue={new URLSearchParams(query).get("service") || ""}>
              <option value="">{section.chooseLabel || "Choose service"}</option>
              {options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          ) : k === "description" ? (
            <textarea name={k} />
          ) : (
            <input
              name={k}
              type={
                {
                  email: "email",
                  mobile: "tel",
                  file: "file",
                  expected: "date",
                  width: "number",
                  height: "number",
                  quantity: "number",
                }[k] || "text"
              }
              step={k === "quantity" ? 1 : "any"}
              accept="image/jpeg,image/png,image/webp"
              required={["customer", "mobile"].includes(k)}
              onChange={(e) => set({ ...estimate, [k]: e.target.value })}
            />
          )}
        </label>
      ))}
      <output>{section.areaLabel || "Estimated area"} · {total} sq ft</output>
      <button disabled={busy || preview}>
        {busy ? "Sending…" : section.submitLabel || "Send request ↗"}
      </button>
      <strong role="status">{notice}</strong>
    </form>
  );
}
function Billboard({ s, options }) {
  const [index, next] = useState(0),
    [angle, rotate] = useState(0);
  const move = (e) => {
    if (
      !e.currentTarget.closest(".none") &&
      e.currentTarget.hasPointerCapture(e.pointerId) &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      rotate(
        Math.max(
          -38,
          Math.min(
            38,
            ((e.clientX - e.currentTarget.getBoundingClientRect().left) / e.currentTarget.offsetWidth) * 76 -
              38,
          ),
        ),
      );
  };
  return (
    <div
      className="billboard"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.click();
      }}
      style={{
        transform:
          "perspective(900px) translateX(" +
          (Number(s.position) || 0) +
          "%) rotateY(" +
          ((s.rotation === "" || s.rotation == null ? -12 : Number(s.rotation)) + angle) +
          "deg) scale(" +
          (Number(s.scale) || 1) +
          ")",
      }}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={move}
      onPointerUp={() => rotate(0)}
      onClick={(e) => {
        if (!s.image) next((index + 1) % Math.max(options.length, 1));
        else if (!e.currentTarget.closest(".none") && !matchMedia("(prefers-reduced-motion: reduce)").matches)
          rotate(angle ? 0 : 20);
      }}
    >
      {s.image ? (
        <img src={s.image} draggable="false" alt={s.alt || s.heading} />
      ) : (
        <>
          <small>{s.billboardLabel || "LIMELIGHT"} / {String(index + 1).padStart(2, "0")}</small>
          <b>{options[index] || s.heading}</b>
          <small>{s.nextServiceLabel || "Next service →"}</small>
        </>
      )}
    </div>
  );
}
function Experience({ heading, duration, effect }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    const number = Number(heading.replace(/\+$/, ""));
    if (
      !number ||
      !window.IntersectionObserver ||
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      el.closest(".none")
    )
      return;
    let frame;
    const observer = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const animate = (now) => {
        const t = Math.min(1, Math.max(0, (now - start) / duration));
        el.textContent = t === 1 ? heading : Math.round(number * t) + (heading.endsWith("+") ? "+" : "");
        if (t < 1) frame = requestAnimationFrame(animate);
      };
      frame = requestAnimationFrame(animate);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [heading, duration, effect]);
  return <h2 ref={ref}>{heading}</h2>;
}
function Clients({ items, title, site }) {
  const track = useRef();
  const slide = (n) =>
    track.current.scrollBy({
      left: n * 230,
      behavior: site.effect === "none" || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  return (
    <section>
      <h2>{items[0].groupTitle || title}</h2>
      <div className="logos" ref={track}>
        {items.map((t, j) => (
          <div key={j}>
            {t.image && <img style={{ height: Number(t.logoHeight) || undefined, maxHeight: Number(t.logoHeight) || 100, objectFit: "contain" }} src={t.image} loading="lazy" alt={t.alt || t.heading} />}
            {t.heading}
            <p>{t.text}</p>
            <Asset section={t} />
            {t.button && <a href={safeLink(t.href)}>{t.button}</a>}
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <>
          <button onClick={() => slide(-1)}>{site.previousLabel || "Previous"}</button>
          <button onClick={() => slide(1)}>{site.nextLabel || "Next"}</button>
        </>
      )}
    </section>
  );
}
function Asset({ section: s }) {
  return (
    <>
      {s.video && <video style={{ maxWidth: "100%" }} controls preload="metadata" src={s.video} />}
      {s.document && (
        <a href={s.document} target="_blank" rel="noreferrer">
          {s.documentLabel || "View document ↗"}
        </a>
      )}
    </>
  );
}
function Gallery({ items, title, site }) {
  const [category, set] = useState("All"),
    [idx, open] = useState(-1);
  const selected = items.some(s => s.category === category) ? category : "All";
  const list = items.filter((s) => selected === "All" || s.category === selected);
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") open(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <section>
      <h2>{items[0].groupTitle || title}</h2>
      {["All", ...new Set(items.map((s) => s.category).filter(Boolean))].map((c) => (
        <button key={c} aria-pressed={selected === c} onClick={() => { set(c); open(-1); }}>
          {c === "All" ? site.allLabel || "All" : c}
        </button>
      ))}
      <div className="tiles">
        {list.map((s, i) => (
          <div key={i}>
            <button onClick={() => open(i)}>
              {s.image && <img loading="lazy" src={s.image} alt={s.alt || s.heading} />}
              {s.heading}
              <p>{s.text}</p>
            </button>
            <Asset section={s} />
            {s.kind === "Product" && !s.href
              ? <a href={"/request-quote?service=" + encodeURIComponent(s.heading)}>{s.button || "Request a quote"}</a>
              : s.button && <a href={safeLink(s.href)}>{s.button}</a>}
          </div>
        ))}
      </div>
      {list[idx] && (
        <div className="viewer" role="dialog">
          <button onClick={() => open(-1)}>{site.closeLabel || "Close ×"}</button>
          <button onClick={() => open((idx + list.length - 1) % list.length)}>←</button>
          <figure>
            {list[idx].image && <img src={list[idx].image} alt={list[idx].alt || list[idx].heading} />}
            <figcaption>
              {list[idx].heading} · {list[idx].text}
            </figcaption>
          </figure>
          <button onClick={() => open((idx + 1) % list.length)}>→</button>
        </div>
      )}
    </section>
  );
}
export function Store({ draft, previewPath = "/" }) {
  const [published, change] = useState(null),
    [menu, toggle] = useState(false);
  const site = draft || published;
  const [path, query] = draft ? previewPath.split("?") : [location.pathname, location.search];
  useEffect(() => {
    if (!draft)
      api
        .get("/site", { timeout: 5000 })
        .then((r) => change(r.data || initial))
        .catch(() => change(initial));
  }, [draft]);
  useEffect(() => {
    if (draft || !site) return;
    document.title = site.title;
    const setMeta = (selector, key, value) => {
      let node = document.head.querySelector(selector);
      if (!node) {
        node = document.createElement("meta");
        node.setAttribute(key, selector.includes("property=") ? selector.match(/property="([^"]+)/)[1] : selector.match(/name="([^"]+)/)[1]);
        document.head.append(node);
      }
      node.content = value || "";
    };
    setMeta('meta[name="description"]', "name", site.description);
    setMeta('meta[property="og:title"]', "property", site.title);
    setMeta('meta[property="og:description"]', "property", site.description);
    if (site.favicon) {
      const icon = document.createElement("link");
      icon.rel = "icon";
      icon.href = site.favicon;
      document.head.append(icon);
      return () => icon.remove();
    }
  }, [site, draft]);
  if (!site) return <div className="loading-screen">Loading Limelight…</div>;
  const live = site.sections.filter((s) => !s.disabled);
  const options = [
    ...new Set(
      live
        .filter((s) => ["Services", "Product"].includes(s.kind))
        .flatMap((s) => s.kind === "Product" ? [s.heading] : s.text?.split("\n") || [])
        .filter(Boolean),
    ),
  ];
  const shown = live.filter((s) =>
    s.page
      ? s.page === "all" || s.page === path
      : path === "/" || pages[path]?.includes(s.kind) || s.kind === "Footer",
  );
  const nav = site["navigation" + path] ?? site.navigation;
  return (
    <main
      className={"store " + site.effect + " " + site.mobile}
      style={{
        "--wine": site.color,
        "--speed": (Number(site.speed) || 600) + "ms",
        background: site.background,
        fontFamily: site.font,
      }}
    >
      <nav>
        <a href="/" className="brand">
          {site.logo ? <img style={{ height: Number(site.logoHeight) || 60, maxHeight: 180, objectFit: "contain" }} src={site.logo} alt={site.name} /> : site.name}
        </a>
        <button className="hamburger" onClick={() => toggle(!menu)}>
          {site.menuLabel || "Menu"}
        </button>
        <div className={menu ? "open" : ""}>
          {nav.split("\n").map((line, i) => {
            const parts = line.trim().split(" "),
              href = parts.pop();
            return (
              <a key={i} href={safeLink(href)}>
                {parts.join(" ")}
              </a>
            );
          })}
        </div>
      </nav>
      {!shown.some((s) => s.kind === "Portfolio") && path === "/portfolio" && (
        <section>
          <h2>{site.portfolioTitle || "Portfolio"}</h2>
          <a href="/contact">{site.portfolioEmpty || "Contact us for project examples ↗"}</a>
        </section>
      )}
      <div className="section-grid">
        {shown.map((s, i) => {
          const kind = s.kind,
            group = shown.filter((t) => t.kind === kind && t.group === s.group);
          if (["Portfolio", "Product", "Clients", "Hero"].includes(kind) && group[0] !== s) return null;
          const style = {
            gridColumn: "span " + Math.min(12, Math.max(1, parseInt(s.columns) || 12)),
            backgroundColor: s.background || undefined,
            color: s.foreground || undefined,
            fontFamily: s.font || undefined,
            textAlign: s.align || undefined,
            "--section-padding": s.padding !== "" && s.padding != null ? Math.min(240, Math.max(0, Number(s.padding))) + "px" : undefined,
            "--wine": s.accent || site.color,
          };
          const anchor = s.anchor || kind;
          if (kind === "Portfolio" || kind === "Product")
            return (
              <div key={i} id={anchor} style={style}>
                <Gallery items={group} site={site} title={kind === "Product" ? site.productTitle || "Products" : site.portfolioTitle || "Portfolio"} />
              </div>
            );
          if (kind === "Hero")
            return (
              <div key={i} id={anchor} style={style}>
                <Hero items={group} options={options} />
              </div>
            );
          if (kind === "Clients")
            return (
              <div key={i} id={anchor} style={style}>
                <Clients items={group} site={site} title={site.clientTitle || "Our clients"} />
              </div>
            );
          return (
            <section key={i} style={style} className={kind} id={s.anchor || kind}>
              {kind === "Experience" ? <Experience heading={s.heading} duration={Number(s.duration) || 800} effect={site.effect} /> : <h2>{s.heading}</h2>}
              <Asset section={s} />
              {s.image && <img loading="lazy" src={s.image} alt={s.alt || s.heading} />}
              {kind === "Services" ? (
                <div className="tiles">
                  {s.text
                    .split("\n")
                    .filter(Boolean)
                    .map((o, j) => (
                      <a key={j} href={"/request-quote?service=" + encodeURIComponent(o)}>
                        {o} ↗
                      </a>
                    ))}
                </div>
              ) : (
                <p>{s.text}</p>
              )}
              {s.button && <a href={safeLink(s.href)}>{s.button}</a>}
              {kind === "Quotation" && (
                <QuoteForm options={options} preview={!!draft} query={query} section={s} />
              )}
              {kind === "Contact" && site.maps && (
                <a href={safeLink(site.maps)}>{site.mapLabel || "Google Maps ↗"}</a>
              )}
              {kind === "Footer" && (
                <div>
                  {site.social && <a href={safeLink(site.social)}>{site.socialLabel || "Social ↗"}</a>}{" "}
                  <a href="/login">{site.employeeLogin || "Employee login"}</a> ·{" "}
                  <a href="/login?portal=website">{site.websiteLogin || "Website admin"}</a>
                </div>
              )}
            </section>
          );
        })}
      </div>
      {!site.hideFloating && (
        <a
          className="floating"
          href={site.whatsapp ? "https://wa.me/" + site.whatsapp.replace(/\D/g, "") : "/request-quote"}
        >
          {site.floatingLabel || (site.whatsapp ? "WhatsApp" : "Enquire ↗")}
        </a>
      )}
    </main>
  );
}
function Hero({ items, options }) {
  const [i, set] = useState(0),
    s = items[i] || items[0];
  return (
    <section className="Hero">
      <div>
        <Asset section={s} />
        {items[0].groupTitle && <small>{items[0].groupTitle}</small>}
        <h1>{s.heading}</h1>
        <p>{s.text}</p>
        {s.button && <a href={safeLink(s.href)}>{s.button}</a>}
        {items.length > 1 && <button onClick={() => set((i + 1) % items.length)}>{s.nextSlideLabel || "Next →"}</button>}
      </div>
      <Billboard s={s} options={options} />
    </section>
  );
}
function Fields({ fields, value, set }) {
  return (
    <div className="tools">
      {fields.map((k) => (
        <label key={k}>
          {k}
          {["text", "navigation", "notes", "description"].includes(k) ? (
            <textarea
              aria-label={k}
              rows="4"
              value={value[k] || ""}
              onChange={(e) => set({ ...value, [k]: e.target.value })}
            />
          ) : (
            <input
              min={k === "logoHeight" ? 12 : ["duration", "speed"].includes(k) ? 1 : undefined}
              max={k === "logoHeight" ? 180 : undefined}
              type={
                {
                  logoHeight: "number", duration: "number", speed: "number",
                  followUp: "date",
                  recceDate: "date",
                  password: "password",
                  email: "email",
                  color: "color",
                  background: k === "background" && value.sections ? "color" : "text",
                }[k] || "text"
              }
              value={["followUp", "recceDate"].includes(k) ? value[k]?.slice(0, 10) || "" : value[k] ?? ""}
              onChange={(e) => set({ ...value, [k]: e.target.value })}
            />
          )}
        </label>
      ))}
    </div>
  );
}
export function Enquiries({ website = false }) {
  const apiClient = website ? websiteApi : erpApi;
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [rows, list] = useState([]),
    [people, staff] = useState([]),
    [clients, companies] = useState([]),
    [status, filter] = useState(new URLSearchParams(location.search).get("status") || ""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const stages = website
    ? ["New", "Contacted", "Closed"]
    : [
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
  const load = () => apiClient.get("/site/enquiries").then((r) => list(r.data));
  useEffect(() => {
    load().catch((e) => fail(msg(e))).finally(() => setLoading(false));
    if (!website)
      for (const [key, set] of [
        ["employees", staff],
        ["clients", companies],
      ])
        erpApi
          .get("/records/" + key + "?limit=100")
          .then(async (r) => {
            const data = r.data.data;
            for (let page = 2; page <= r.data.pagination.pages; page++)
              data.push(...(await apiClient.get("/records/" + key + "?limit=100&page=" + page)).data.data);
            set(data);
          })
          .catch((e) => fail(msg(e)));
    // Refetch when the portal changes; the apiClient/load closures follow the portal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [website]);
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
  const shown = rows.filter((r) => (!status || r.status === status) &&
    [r.customer, r.company, r.mobile, r.service, r.outlet, r.city].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <section className="agency">
      <h2>Website enquiries · {shown.length}</h2>
      <input type="search" aria-label="Search enquiries" placeholder="Customer, phone or outlet" value={search} onChange={e => setSearch(e.target.value)} />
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
            "customer company mobile email service status location outlet area description expected"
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
              {[r.company, r.mobile, r.email, r.state, r.city, r.location, r.outlet, r.expected]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p>
              {r.description} {r.area && r.area + " sq ft"}
            </p>
            {r.image && <a href={r.image}>Reference photo ↗</a>}
            {r.status !== "Converted" && (!website || stages.includes(r.status)) && (
              <>
                <select value={r.status} onChange={(e) => set({ ...r, status: e.target.value })}>
                  {stages.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                {!website && (
                  <>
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
                    <Fields fields={["notes", "followUp", "recceDate"]} value={r} set={set} />
                  </>
                )}
                <button disabled={busy} onClick={() => save(r)}>
                  Save
                </button>
                {!website && r.status === "Approved" && (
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
                      Convert saved approval to project & work order
                    </button>
                  </>
                )}
              </>
            )}
            {!website && r.status !== "Converted" && (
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
            {!website &&
              r.estimates?.map((q, i) => (
                <div key={i}>
                  {q.date} · ₹{q.amount}
                  <Downloads title="Quotation" rows={[q]} />
                </div>
              ))}
            {r.project && !website && <a href={"/recce?project=" + r.project}>View project →</a>}
          </article>
        );
      })}
    </section>
  );
}
const empty = { status: "active", websitePermissions: [] };
export function Admin() {
  const { websiteUser: portalUser, logout } = useAuth(),
    superuser = portalUser?.role === "super_admin",
    can = (k) => superuser || portalUser?.websitePermissions?.includes(k);
  const [versions, setVersions] = useState([]),
    [site, change] = useState(initial),
    [history, logs] = useState([]),
    [admins, accounts] = useState([]),
    [admin, edit] = useState(empty),
    [showAdminPassword, setShowAdminPassword] = useState(false),
    [notice, say] = useState(""),
    [busy, wait] = useState(false),
    [section, pick] = useState(0),
    drag = useRef();
  const tabs = [
    ...(can("content") ? ["Builder", "Products", "Media", "Import PowerPoint", "Preview", "History"] : can("media") ? ["Media"] : []),
    ...(can("enquiries") ? ["Enquiries"] : []),
    ...(can("content") ? ["Accounts"] : []),
  ];
  const [tab, show] = useState(tabs[0]);
  const contentAccess = can("content");
  const [base, mark] = useState(null),
    [navPage, setNav] = useState("/"),
    [more, hasMore] = useState(true);
  async function historyPage(older) {
    try {
      const pages = (
        await websiteApi.get("/site/versions", { params: { before: older ? versions.at(-1)?._id : undefined } })
      ).data;
      setVersions(older ? [...versions, ...pages] : pages);
      hasMore(pages.length === 20);
      if (!older) mark(pages[0]?._id || "initial");
    } catch (e) {
      say(msg(e));
    }
  }
  useEffect(() => {
    let active = true;
    async function load() {
      if (contentAccess) {
        const pages = (await websiteApi.get("/site/versions")).data;
        if (!active) return;
        setVersions(pages);
        mark(pages[0]?._id || "initial");
        hasMore(pages.length === 20);
        if (pages[0]) change(pages[0].content);
        websiteApi
          .get("/site/history")
          .then((r) => logs(r.data))
          .catch(() => say("Activity history unavailable."));
      }

    }
    Promise.resolve()
      .then(load)
      .catch((e) => say(msg(e)));
    return () => {
      active = false;
    };
  }, [contentAccess]);
  useEffect(() => {
    if (tab !== "Accounts") return;
    const controller = new AbortController();
    websiteApi.get("/site/admins", { signal: controller.signal })
      .then(({ data }) => accounts(data))
      .catch((e) => { if (!controller.signal.aborted) say(msg(e)); });
    return () => controller.abort();
  }, [tab]);
  async function save(published) {
    wait(true);
    try {
      if (tab === "Accounts") {
        if (admin.password) {
          if (admin.password.length < 12) throw new Error("Password must contain at least 12 characters");
          if (admin.password !== admin.confirmPassword) throw new Error("Password and confirmation do not match");
        }
        await websiteApi.post("/site/admins", admin);
        edit(empty);
        accounts((await websiteApi.get("/site/admins")).data);
      } else {
        const { data } = await websiteApi.post("/site/versions", { content: site, published, baseVersion: base });
        mark(data._id);
        setVersions((old) => [data, ...old]);
        websiteApi
          .get("/site/history")
          .then((r) => logs(r.data))
          .catch(() => say("Saved. Activity history unavailable."));
      }
      say(published ? "Published" : "Saved");
    } catch (e) {
      say(msg(e));
    } finally {
      wait(false);
    }
  }
  const sections = site.sections,
    active = sections[section];
  function update(v) {
    change({ ...site, sections: sections.map((s, i) => (i === section ? v : s)) });
  }
  function move(from, to) {
    if (!sections[from] || !sections[to]) return;
    const list = [...sections];
    list.splice(to, 0, list.splice(from, 1)[0]);
    change({ ...site, sections: list });
    pick(to);
  }
  function append(s) {
    pick(sections.length);
    change({ ...site, sections: [...sections, { heading: "", text: "", ...s }] });
    show("Builder");
  }
  const assetKeys = ["logo", "favicon", "image", "video", "document"];
  const inUse = (url) => [site, ...site.sections].some((obj) => assetKeys.some((key) => obj[key] === url));
  function replaceAsset(old, url) {
    function replace(obj) {
      const next = { ...obj };
      for (const k of assetKeys) if (obj[k] === old) next[k] = url;
      return next;
    }
    change({ ...replace(site), sections: site.sections.map(replace) });
    say("Replacement ready in editor. Preview and publish to make it live.");
  }
  function choose(media, target) {
    if (["video", "document"].includes(target)) update({ ...active, [target]: media.url });
    else if (target === "section") update({ ...active, image: media.url, alt: media.alt });
    else if (target === "portfolio")
      return append({
        kind: "Portfolio",
        text: "",
        heading: media.alt || "",
        image: media.url,
        alt: media.alt,
      });
    else change({ ...site, [target]: media.url });
    show("Builder");
  }
  if (contentAccess && !base)
    return (
      <div className="agency centre">
        {notice || "Loading website versions…"}
        <button onClick={() => logout(true)}>Sign out</button>
      </div>
    );
  return (
    <div className="agency centre">
      <header className="centre-heading">
        <span>LIMELIGHT / WEBSITE</span>
        <h2>Website Management Centre</h2>
        <a href="/" target="_blank" rel="noreferrer">View live website ↗</a>
      </header>
      <p>
        {portalUser.name} · {sections.length} sections · {versions.length} recent versions
      </p>
      <div className="tools centre-tabs">
        {tabs.map((k) => (
          <button
            key={k}
            aria-pressed={tab === k}
            onClick={() => {
              say("");
              show(k);
            }}
          >
            {k}
          </button>
        ))}
        {superuser && <a href="/erp">ERP ↗</a>}
        <button onClick={() => logout(true)}>Sign out</button>
      </div>
      {can("content") && ["Builder", "Products", "Preview", "History"].includes(tab) && (
        <div className="tools">
          <button disabled={busy || !base} onClick={() => save(false)}>
            Save draft
          </button>
          {can("publish") && (
            <button disabled={busy || !base} onClick={() => save(true)}>
              Publish
            </button>
          )}
        </div>
      )}
      <strong role="status">{notice}</strong>
      {!tabs.length && <p>No website permissions assigned.</p>}
      {["Builder", "Preview"].includes(tab) && (
        <Preview paths={["/", ...Object.keys(pages)]}>
          {(path) => <Store key={path} draft={site} previewPath={path} />}
        </Preview>
      )}
      {tab === "Products" && (
        <article>
          <h3>Products and categories</h3>
          <p>Products appear on the homepage and Services page. Edit a product to add media or change its visibility.</p>
          <form className="tools" onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const heading = form.get("product").trim(), category = form.get("category").trim();
            if (!heading || !category || category === "All") return say("Enter a product and a category other than All.");
            if (sections.some((s) => s.kind === "Product" && s.heading.toLowerCase() === heading.toLowerCase()))
              return say("A product with this name already exists.");
            say("");
            append({ kind: "Product", heading, category });
          }}>
            <label>Product name<input required name="product" maxLength={120} /></label>
            <label>Category<input required name="category" list="categories" maxLength={80} /></label>
            <datalist id="categories">
              {[...new Set(sections.filter(s => s.kind === "Product").map(s => s.category))].map(c => <option key={c} value={c} />)}
            </datalist>
            <button>Add product</button>
          </form>
          {sections.map((s, i) => s.kind === "Product" && (
            <p key={i}>{s.category} · {s.heading} {s.disabled && "(hidden)"}
              <button onClick={() => { pick(i); show("Builder"); }}>Edit product</button>
            </p>
          ))}
        </article>
      )}
      {tab === "Builder" && (
        <>
          <details>
            <summary>Brand, navigation, SEO, contact & motion</summary>
            <Fields
              fields={Object.keys(initial).filter((k) => !["sections", "logo", "favicon", "effect", "mobile"].includes(k))}
              value={site}
              set={change}
            />
            <div className="tools">
              <label>Animation<select aria-label="Animation" value={site.effect || "none"} onChange={e => change({ ...site, effect: e.target.value })}>
                <option value="rise">Rise on scroll</option><option value="none">No motion</option>
              </select></label>
              <label>Mobile layout<select value={site.mobile || "stack"} onChange={e => change({ ...site, mobile: e.target.value })}>
                <option value="stack">Stack</option><option value="compact">Compact</option>
              </select></label>
              <button onClick={() => show("Media")}>Choose logo or favicon</button>
            </div>
            <p>Use one label and path per line. Speed controls tile transitions in milliseconds. Logo height uses pixels.</p>
            <label>
              Page navigation
              <select value={navPage} onChange={(e) => setNav(e.target.value)}>
                {["/", ...Object.keys(pages)].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <textarea
              aria-label="Page navigation links"
              value={site["navigation" + navPage] ?? site.navigation}
              onChange={(e) => change({ ...site, ["navigation" + navPage]: e.target.value })}
            />
            <button
              onClick={() => {
                const copy = { ...site };
                delete copy["navigation" + navPage];
                change(copy);
              }}
            >
              Use shared navigation
            </button>
            <label>
              <input
                type="checkbox"
                checked={!!site.hideFloating}
                onChange={(e) => change({ ...site, hideFloating: e.target.checked })}
              />
              Hide floating enquiry
            </label>
            {site.logo && <img src={site.logo} height={Number(site.logoHeight) || 60} alt="Current company logo" />}
            {["logo", "favicon"].map(
              (k) =>
                site[k] && (
                  <button key={k} onClick={() => change({ ...site, [k]: "" })}>
                    Clear {k}
                  </button>
                ),
            )}
          </details>
          <div className="builder">
            <article>
              <h3>Page sections</h3>
              {sections.map((s, i) => (
                <button
                  key={i}
                  title={s.heading}
                  draggable
                  onDragStart={() => (drag.current = i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => move(drag.current, i)}
                  aria-pressed={i === section}
                  onClick={() => pick(i)}
                >
                  {i + 1} · {s.kind} {s.disabled ? "(hidden)" : ""}
                </button>
              ))}
              <button onClick={() => append({ kind: "About", heading: "", text: "" })}>+ Add section</button>
            </article>
            {active && (
              <article>
                <select aria-label="Section type" value={active.kind} onChange={(e) => update({ ...active, kind: e.target.value })}>
                  {kinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <button onClick={() => update({ ...active, disabled: !active.disabled })}>
                  {active.disabled ? "Enable" : "Disable"}
                </button>
                <button onClick={() => append({
                  ...active,
                  anchor: "",
                  ...(active.kind === "Product" ? { heading: active.heading + " (copy)" } : {}),
                })}>Duplicate</button>
                <button
                  onClick={() => {
                    change({ ...site, sections: sections.filter((_, i) => i !== section) });
                    pick(0);
                  }}
                >
                  Delete
                </button>
                <button aria-label="Move section up" disabled={!section} onClick={() => move(section, section - 1)}>
                  ↑
                </button>
                <button aria-label="Move section down" disabled={section === sections.length - 1} onClick={() => move(section, section + 1)}>
                  ↓
                </button>
                <Fields
                  fields={[
                    "heading",
                    "text",
                    "button",
                    "href",
                    ...(active.image ? ["alt"] : []),
                    ...(active.document ? ["documentLabel"] : []),
                    ...(["Portfolio", "Product"].includes(active.kind) ? ["category"] : []),
                    ...(active.kind === "Clients" ? ["logoHeight"] : []),
                    ...(active.kind === "Experience" ? ["duration"] : []),
                    ...(active.kind === "Hero" ? ["position", "scale", "rotation", "billboardLabel", "nextServiceLabel", "nextSlideLabel"] : []),
                  ]}
                  value={active}
                  set={update}
                />
                <details>
                  <summary>Layout, page and colours</summary>
                  <p>Enter colours as hex values, padding in pixels and an anchor without #. Link to the anchor with # followed by its name.</p>
                  <label>
                    Show on
                    <select
                      value={active.page || ""}
                      onChange={(e) => update({ ...active, page: e.target.value })}
                    >
                      <option value="">Default pages</option>
                      <option value="all">All pages</option>
                      {["/", ...Object.keys(pages)].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Width in 12-column grid
                    <input
                      type="range"
                      min="1"
                      max="12"
                      value={active.columns || 12}
                      onChange={(e) => update({ ...active, columns: e.target.value })}
                    />
                    {active.columns || 12}
                  </label>
                  <Fields
                    fields={[
                      "background",
                      "foreground",
                      "accent",
                      "font",
                      "align",
                      "padding",
                      "anchor",
                      ...(["Portfolio", "Product", "Hero", "Clients"].includes(active.kind)
                        ? ["group", "groupTitle"]
                        : []),
                    ]}
                    value={active}
                    set={update}
                  />
                  <p>
                    Use matching group names to combine slides or galleries. The first item sets group
                    styling. Sections stack on mobile.
                  </p>
                </details>
                {active.kind === "Quotation" && (
                  <details>
                    <summary>Quotation form labels</summary>
                    <Fields
                      fields={[
                        "submitLabel", "chooseLabel", "areaLabel",
                        ..."customer company mobile email service state city location outlet width height quantity expected description file"
                          .split(" ")
                          .map((k) => "label_" + k),
                      ]}
                      value={active}
                      set={update}
                    />
                  </details>
                )}
                {active.kind === "Services" && <p>One service per line</p>}
                {active.kind === "Experience" && <p>Use a number with an optional + to animate the counter. Duration is in milliseconds.</p>}
                {active.kind === "Hero" && <p>Position uses percent, rotation uses degrees and a scale of 1 is full size. Duplicate this section to add a slide.</p>}
                {["video", "document"].map(
                  (k) =>
                    active[k] && (
                      <button key={k} onClick={() => update({ ...active, [k]: "" })}>
                        Remove {k}
                      </button>
                    ),
                )}
                {active.image && (
                  <>
                    <img width="140" src={active.image} alt="Selected" />
                    <button onClick={() => update({ ...active, image: "" })}>Remove image</button>
                  </>
                )}
                <button onClick={() => show("Media")}>Choose media</button>
              </article>
            )}
          </div>
        </>
      )}
      <React.Suspense fallback={<p>Loading media tools…</p>}>
      {tab === "Media" && (
        <Library
          editable={contentAccess}
          inUse={inUse}
          replaceAsset={replaceAsset}
          choose={choose}
          upload={can("media")}
          active={active}
        />
      )}
      {can("content") && (
        <div hidden={tab !== "Import PowerPoint"}>
          <Importer upload={can("media")} append={append} />
        </div>
      )}
      </React.Suspense>
      {tab === "History" && (
        <>
          <button onClick={() => historyPage(false)}>Refresh history and retain editor</button>
          {versions.map((v) => (
            <article key={v._id}>
              <Comparison saved={v.content} draft={site} />
              {v.author} · {new Date(v.createdAt).toLocaleString()} · {v.published ? "Published" : "Draft"}{" "}
              <button
                onClick={() => {
                  change(v.content);
                  pick(0);
                  show("Builder");
                }}
              >
                Restore in editor
              </button>
            </article>
          ))}
          {more && <button onClick={() => historyPage(true)}>Older versions</button>}
          {history.map((h) => (
            <p key={h._id}>
              {h.userName} · {h.action} · {new Date(h.createdAt).toLocaleString()}
            </p>
          ))}
        </>
      )}
      {tab === "Enquiries" && <Enquiries website />}
      {tab === "Accounts" && (
        <>
          <button onClick={() => edit(empty)}>New administrator</button>
          {admins.map((a) => (
            <button key={a._id} disabled={!a.websitePermissions.every(can)} onClick={() => edit(a)}>
              {a.name} · {a.status}
            </button>
          ))}
          <div className="tools">
            <label>
              Name
              <input value={admin.name || ""} onChange={(e) => edit({ ...admin, name: e.target.value })} />
            </label>
            <label>
              Email
              <input value={admin.email || ""} onChange={(e) => edit({ ...admin, email: e.target.value })} />
            </label>
            <label>
              Password
              <input
                type={showAdminPassword ? "text" : "password"}
                value={admin.password || ""}
                onChange={(e) => edit({ ...admin, password: e.target.value })}
              />
              <button
                type="button"
                onClick={() => setShowAdminPassword((v) => !v)}
                aria-label={showAdminPassword ? "Hide password" : "Show password"}
              >
                {showAdminPassword ? "🙈" : "👁"}
              </button>
            </label>
            <label>
              Confirm password
              <input type={showAdminPassword ? "text" : "password"} value={admin.confirmPassword || ""} onChange={(e) => edit({ ...admin, confirmPassword: e.target.value })} />
            </label>
            <p className="module-hint">
              Leave password blank to retain access. A new password resets access. New passwords need at least
              12 characters.
            </p>
          </div>
          <select value={admin.status} onChange={(e) => edit({ ...admin, status: e.target.value })}>
            <option>active</option>
            <option>inactive</option>
          </select>
          {["content", "media", "publish", "enquiries"].map((k) => (
            <label key={k}>
              <input
                type="checkbox"
                disabled={!can(k)}
                checked={admin.websitePermissions.includes(k)}
                onChange={(e) =>
                  edit({
                    ...admin,
                    websitePermissions: e.target.checked
                      ? [...admin.websitePermissions, k]
                      : admin.websitePermissions.filter((p) => p !== k),
                  })
                }
              />
              {k}
            </label>
          ))}
          <button disabled={busy} onClick={() => save(false)}>
            Save administrator
          </button>
        </>
      )}
    </div>
  );
}
