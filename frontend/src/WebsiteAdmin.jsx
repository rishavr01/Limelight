import {ApprovedCopy} from "./PortfolioRelease";
import React, { useEffect, useState, useRef } from "react";
import { useAuth } from "./context/session";
import { erpApi, websiteApi } from "./services/api";
import { Downloads } from "./Downloads";
import { uploadMedia } from "./mediaUpload";
const Importer = React.lazy(() => import("./Media").then(m => ({ default: m.Importer })));
const Library = React.lazy(() => import("./Media").then(m => ({ default: m.Library })));
import { Preview, Comparison } from "./Preview";
import { Store } from "./Store";
import { Introduction } from "./Introduction";
import { initial, pages, itemSlug, msg } from "./storeContent";
import choices from "../../backend/utils/design.json";
function DesignOptions({keys, value, set}) {
  return <div className="tools">{keys.map(key=><label key={key}>{choices[key].label}
    <select value={value[key] || choices[key].values[0]} onChange={e=>set({...value,[key]:e.target.value})}>
      {choices[key].values.map(option=><option key={option}>{option}</option>)}
    </select></label>)}</div>
}
import "./management.css";
const styleKeys=["columns","padding","align","font","accent","background","foreground","animation","animationDuration","easing","pageWidth"];
const kinds = ["Comparison","Tour","Simulator","Materials","Brochure",
  "Showcase",
  "Process", "Location", "Mission", "Vision", "Values", "Team", "Certifications", "Awards",
  "Custom",
  "Custom Content",
  "Hero",
  "Text",
  "Image",
  "Video",
  "Image and Text",
  "About",
  "Experience",
  "Statistics",
  "Services",
  "Product",
  "Portfolio",
  "Gallery",
  "Clients",
  "Timeline",
  "FAQ",
  "Machinery",
  "Workshop",
  "Coverage",
  "Why us",
  "Testimonials",
  "Quotation",
  "Call to Action",
  "Contact",
  "Footer",
];
function Fields({ fields, value, set }) {
  return (
    <div className="tools">
      {fields.map((k) => (
        <label key={k}>
          {k}
          {["hideDesktop", "hideMobile"].includes(k) ? (
            <input type="checkbox" checked={!!value[k]} onChange={(e) => set({ ...value, [k]: e.target.checked })} />
          ) : k==="imageFit" ? (
            <select value={value[k]||"cover"} onChange={e=>set({...value,[k]:e.target.value})}><option>cover</option><option>contain</option><option>fill</option></select>
          ) : k==="imagePosition" ? (
            <select value={value[k]||"center"} onChange={e=>set({...value,[k]:e.target.value})}><option>center</option><option>top</option><option>bottom</option><option>left</option><option>right</option></select>
          ) : ["imageOpacity","imageBrightness"].includes(k) ? (
            <input type="range" min="0" max="150" value={value[k]??100} onChange={e=>set({...value,[k]:Number(e.target.value)})}/>
          ) : k==="imageZoom" ? (
            <input type="range" min="100" max="180" value={value[k]??100} onChange={e=>set({...value,[k]:Number(e.target.value)})}/>
          ) : ["imageWidth","imageHeight"].includes(k) ? (
            <input type="number" min="0" max="3000" value={value[k]||""} onChange={e=>set({...value,[k]:e.target.value})}/>
          ) : ["questions","overview","features","process","text", "footerLinks", "navigation", "notes", "description", "intro"].includes(k) ? (
            <textarea
              aria-label={k}
              rows="4"
              value={value[k] || ""}
              onChange={(e) => set({ ...value, [k]: e.target.value })}
            />
          ) : (
            <input
              step={k.endsWith("Intensity") ? "any" : undefined}
              min={["environmentDuration"].includes(k) ? 40 : ["environmentSpeed"].includes(k) ? 0.25 : ["creativeDuration"].includes(k) ? 8000 : k==="introDuration"?1200:k==="introZoom"?100:k==="introOverlay"?0:k==="introLogoWidth"?80:["logoHeight", "mobileLogoHeight", "heroLogoHeight", "footerLogoHeight"].includes(k) ? 12 : ["logoWidth", "mobileLogoWidth", "heroLogoWidth", "footerLogoWidth"].includes(k) ? 24 : ["logoGap", "mobileLogoGap", "heroLogoGap", "footerLogoGap", "animationDelay", "logoAnimationDelay"].includes(k) ? 0 : ["duration", "speed", "animationDuration", "logoAnimationDuration"].includes(k) ? 1 : ["animationIntensity", "logoAnimationIntensity"].includes(k) ? 0 : undefined}
              max={["environmentDuration"].includes(k)?600:["environmentSpeed"].includes(k)?3:["creativeDuration"].includes(k)?120000:k==="introDuration"?8000:k==="introZoom"?130:k==="introOverlay"?80:k==="introLogoWidth"?520:["logoHeight", "mobileLogoHeight", "heroLogoHeight", "footerLogoHeight"].includes(k) ? 180 : ["logoWidth", "mobileLogoWidth", "heroLogoWidth", "footerLogoWidth"].includes(k) ? 600 : ["logoGap", "mobileLogoGap", "heroLogoGap", "footerLogoGap"].includes(k) ? 100 : ["animationIntensity", "logoAnimationIntensity"].includes(k) ? 1.5 : undefined}
              type={
                {
                  logoHeight: "number", logoWidth: "number", logoGap: "number", mobileLogoHeight: "number", mobileLogoWidth: "number", mobileLogoGap: "number", heroLogoHeight: "number", heroLogoWidth: "number", heroLogoGap: "number", footerLogoHeight: "number", footerLogoWidth: "number", footerLogoGap: "number", duration: "number", speed: "number", animationDuration: "number", animationDelay: "number", animationIntensity: "number", logoAnimationDuration: "number", logoAnimationDelay: "number", logoAnimationIntensity: "number", environmentDuration:"number", environmentSpeed:"number", creativeDuration:"number",introDuration:"number",introZoom:"number",introOverlay:"number",introLogoWidth:"number",
                  followUp: "date",
                  recceDate: "date",
                  password: "password",
                  email: "email",
                  color: "color",deep:"color",ink:"color",gold:"color",introBackground:"color",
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
              {[r.company, r.mobile, r.email, r.state, r.city, r.location, r.outlet,r.material, r.expected,r.budget && "Budget ₹"+r.budget]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p>
              {r.description} {r.area && r.area + " sq ft"}
            </p>
            {r.image && <a href={r.image}>Reference attachment ↗</a>}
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
function StageEditor({active,update}) {
  const rows=active.text ? active.text.split("\n") : [];
  const save=lines=>update({...active,text:lines.join("\n")});
  return <details><summary>Manage stages</summary>
    {rows.map((row,i)=><div className="tools" key={i}>
      <label>Stage {i+1}<input value={row.replace(/^~ /,"")} onChange={e=>save(rows.map((v,j)=>j===i?(row.startsWith("~ ")?"~ ":"")+e.target.value:v))}/></label>
      <button onClick={()=>save(rows.map((v,j)=>j!==i?v:v.startsWith("~ ")?v.slice(2):"~ "+v))}>{row.startsWith("~ ")?"Show stage":"Hide stage"}</button>
      <button onClick={()=>save([...rows.slice(0,i),row,...rows.slice(i)])}>Copy stage</button>
      <button disabled={!i} onClick={()=>save([...rows.slice(0,i-1),row,rows[i-1],...rows.slice(i+1)])}>Earlier</button>
      <button onClick={()=>save(rows.filter((_,j)=>j!==i))}>Remove stage</button>
    </div>)}
    <button onClick={()=>save([...rows,"~ New stage | "])}>Add hidden stage</button>
  </details>
}
function Overview({site,versions,overview,open,show}) {
  const [query,search]=useState("");
  const destinations=[
    ["Homepage","Hero"],["Pages & navigation","#global"],["Branding & typography","#global"],["Billboard Studio","#boards"],["Animation Studio","#motion"],["Services","Services"],["Service details","Product"],["Signage simulator","Simulator"],["Materials","Materials"],["Before and after","Comparison"],["Workshop tour","Tour"],["Video showcase","Video"],["Brochures","Brochure"],["Portfolio & case studies","Portfolio"],["Company information","About"],["Workshop","Workshop"],["Operational areas","Coverage"],["Clients","Clients"],["Testimonials","Testimonials"],["Process","Process"],["FAQ","FAQ"],["Contact","Contact"],["Quotation","Quotation"],["Footer","Footer"],["SEO","#seo"],["Website settings","#global"]
  ].filter(([label])=>label.toLowerCase().includes(query.toLowerCase()));
  return <section className="overview">
    <div><h3>Manage content</h3>
      <input type="search" placeholder="Find a module" aria-label="Find a module" value={query} onChange={e=>search(e.target.value)}/>
      {!destinations.length && <p>No matching modules</p>}
      <div className="destinations">{destinations.map(([label,target])=><button key={label} onClick={()=>open(target)}>{label} ↗</button>)}</div>
    </div>
    <div><h3>Recent revisions</h3>
      {versions.length===0 && <p>No saved versions yet.</p>}
      {versions.slice(0,4).map(v=><p key={v._id}>{v.published?"Published":"Draft"} · {new Date(v.createdAt).toLocaleString()} · {v.author}</p>)}
      <button onClick={()=>show("History")}>Compare revisions</button>
      <h3>Media library</h3>
      {overview?.media?.map(row=><p key={row._id}>{row._id} · {row.count}</p>)}
      <button onClick={()=>show("Media")}>Manage assets</button>
      {overview?.enquiries && <><h3>Recent enquiries</h3>
        {overview.enquiries.map(row=><p key={row._id}>{row.service} · {row.status}</p>)}
        <button onClick={()=>show("Enquiries")}>Open inbox</button></>}
      <p>{site.sections.filter(s=>s.disabled).length} hidden sections</p>
    </div>
  </section>
}
export function Admin() {
  const { websiteUser: portalUser, logout } = useAuth(),
    superuser = portalUser?.role === "super_admin",
    can = (k) => superuser || portalUser?.websitePermissions?.includes(k);
  const [versions, setVersions] = useState([]),
    [site, setSite] = useState(initial),
    [overview, report] = useState(null),
    [past, pushPast] = useState([]), [future, pushFuture] = useState([]),
    [lookup, search] = useState(""),
    [history, logs] = useState([]),
    [admins, accounts] = useState([]),
    [admin, edit] = useState(empty),
    [showAdminPassword, setShowAdminPassword] = useState(false),
    [notice, say] = useState(""),
    [busy, wait] = useState(false),
    [section, pick] = useState(0),
    [logoPreview, setLogoPreview] = useState(false),
    drag = useRef();
  const [copied,setCopied]=useState(null);
  const [directUpload,setDirectUpload]=useState("");
  const saved=versions[0]?.content || initial;
  const dirty=JSON.stringify(saved)!==JSON.stringify(site);
  useEffect(()=>{
    if(!dirty)return;
    const warn=e=>{e.preventDefault();e.returnValue=""};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);
  const tabs = [
    ...(can("content") ? ["Builder", "Overview", "Products", "Media", "Import PowerPoint", "Preview", "History"] : can("media") ? ["Media"] : []),
    ...(can("enquiries") ? ["Enquiries"] : []),
    ...(can("content") ? ["Accounts"] : []),
  ];
  const [tab, show] = useState(tabs[0]);
  const contentAccess = can("content");
  const [base, mark] = useState(null),
    [navPage, setNav] = useState("/"),
    [seoPage, setSeoPage] = useState("Home"),
    [brandTarget, setBrandTarget] = useState("logo"),
    [more, hasMore] = useState(true);
  const editorId=portalUser?.id||portalUser?._id;
  const recoveryKey="limelight:editor:"+editorId;
  const [recoverable,recover]=useState(null);
  const [auto,enableAuto]=useState(false);
  useEffect(()=>{
    if(!contentAccess || !base || !editorId)return;
    const timer=setTimeout(()=>{
      try{
        const entry=JSON.parse(sessionStorage.getItem(recoveryKey));
        recover(entry?.base===base && Array.isArray(entry.site?.sections)?entry.site:null);
        if(entry && entry.base!==base)sessionStorage.removeItem(recoveryKey);
      }catch{recover(null)}
    },0);
    return ()=>clearTimeout(timer);
  },[base,contentAccess,recoveryKey,editorId]);
  useEffect(()=>{
    if(!auto || !dirty || !base || !editorId || !contentAccess)return;
    const timer=setTimeout(()=>{
      try{sessionStorage.setItem(recoveryKey,JSON.stringify({base,site}))}
      catch{say("Local recovery unavailable. Save a draft instead.")}
    },700);
    return ()=>clearTimeout(timer);
  },[base,dirty,auto,site,contentAccess,recoveryKey,editorId]);

  useEffect(()=>{
    if(!contentAccess) return;
    const controller=new AbortController();
    websiteApi.get("/site/overview",{signal:controller.signal}).then(({data})=>report(data)).catch(()=>{
      if(!controller.signal.aborted)report({error:true});
    });
    return ()=>controller.abort();
  },[base,contentAccess,tab]);
  function change(next) {
    pushPast(rows=>[...rows.slice(-39),{site,section}]);
    pushFuture([]);
    setSite(next);
  }
  function travel(rows,saveFrom,saveTo) {
    const entry=rows.at(-1);
    if(!entry)return;
    saveTo(list=>[...list,{site,section}]);
    saveFrom(rows.slice(0,-1));
    setSite(entry.site);
    pick(Math.max(0,Math.min(entry.section,entry.site.sections.length-1)));
  }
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
        if (pages[0]) setSite(pages[0].content);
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
  async function save(published,withdrawn=false) {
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
        const { data } = await websiteApi.post("/site/versions", { content: site, published, withdrawn, baseVersion: base });
        mark(data._id);
        setVersions((old) => [data, ...old]);
        websiteApi
          .get("/site/history")
          .then((r) => logs(r.data))
          .catch(() => say("Saved. Activity history unavailable."));
      }
      say(withdrawn?"Unpublished":published ? "Published" : "Saved");
    } catch (e) {
      say(msg(e));
    } finally {
      wait(false);
    }
  }
  const sections = site.sections,
    active = sections[section];
  const directMediaKeys=active?["image","document",...(active.kind==="Hero"?["mobileImage","beforeImage","extraImage","extraImage2","video","model"]: ["Portfolio","Product","Comparison","Gallery","Video","Simulator"].includes(active.kind)?["mobileImage","beforeImage","extraImage","extraImage2","extraVideo","video"]:active.kind==="Materials"?Array.from({length:8},(_,i)=>"sample"+i):["mobileImage","extraImage"])]:[];
  const previewPaths = ["/",...new Set(sections.map(s=>s.page).filter(p=>p?.startsWith("/pages/"))), ...Object.keys(pages), ...site.sections.filter(t=>t.kind==="Services" && !t.disabled).flatMap(t=>t.text.split("\n").filter(Boolean).map(name=>"/services/"+itemSlug({heading:name}))), ...new Set(site.sections.filter(section => ["Product", "Portfolio"].includes(section.kind) && !section.disabled).map(section => `/${section.kind === "Product" ? "services" : "portfolio"}/${itemSlug(section)}`))];
  function update(v) {
    change({ ...site, sections: sections.map((s, i) => (i === section ? v : s)) });
  }
  async function uploadSectionAsset(file,key){
    if(!file||!can("media")){say("Media upload permission is required.");return}
    const folder=key==="document"?"Documents":key==="model"?"Models":/video$/i.test(key)?"Videos":active?.kind==="Portfolio"?"Portfolio":active?.kind==="Product"||active?.kind==="Services"?"Services":active?.kind==="Workshop"||active?.kind==="Machinery"?"Workshop":"Homepage";
    try{
      setDirectUpload(`${file.name} · 0%`);
      const response=await uploadMedia(file,folder,progress=>setDirectUpload(`${file.name} · ${progress}`));
      const media=response.data||response;
      update({...active,[key]:media.url,...(key==="image"?{alt:media.alt||active.alt||""}:{})});
      setDirectUpload(`${file.name} · uploaded to Media Library`);
      say("Asset uploaded and added to the current draft. Save and publish to make it public.");
    }catch(error){setDirectUpload("");say(error.response?.data?.message||`Upload failed (${error.response?.status||"network"}). Check media credentials and backend logs.`)}
  }
  async function uploadIntroductionAsset(file,key){
    if(!file||!can("media")){say("Media upload permission is required.");return}
    const folder=/video$/i.test(key)?"Videos":key==="introModel"?"Models":"Homepage";
    try{
      setDirectUpload(`${file.name} · 0%`);
      const response=await uploadMedia(file,folder,progress=>setDirectUpload(`${file.name} · ${progress}`));
      const media=response.data||response;
      change({...site,[key]:media.url});
      setDirectUpload(`${file.name} · uploaded to Media Library`);
      say("Introduction asset added to the draft. Save and publish to make it live.");
    }catch(error){setDirectUpload("");say(error.response?.data?.message||`Upload failed (${error.response?.status||"network"}). Check media credentials and backend logs.`)}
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
  const assetKeys = [...Array.from({length:8},(_,i)=>"sample"+i),"model","mobileImage","beforeImage","extraImage","extraImage2","extraVideo","logo", "loginLogo", "mobileLogo", "heroLogo", "footerLogo", "favicon", "image", "video", "document", "introLogo", "introPhoto", "introBillboardImage", "introBackgroundImage", "introVideo", "introMobileImage", "introModel", "introVideoPoster"];
  const inUse = (url) => [site, ...site.sections].some((obj) => assetKeys.some((key) => obj[key] === url) || Object.entries(obj).some(([key, value]) => /^seo[A-Z].*Image$/.test(key) && value === url));
  function replaceAsset(old, url) {
    function replace(obj) {
      const next = { ...obj };
      for (const k of Object.keys(obj)) if ((assetKeys.includes(k) || /^seo[A-Z].*Image$/.test(k)) && obj[k] === old) next[k] = url;
      return next;
    }
    change({ ...replace(site), sections: site.sections.map(replace) });
    say("Replacement ready in editor. Preview and publish to make it live.");
  }
  function choose(media, target) {
    if ([...Array.from({length:8},(_,i)=>"sample"+i),"model","video","document","mobileImage","beforeImage","extraImage","extraImage2","extraVideo"].includes(target)) update({ ...active, [target]: media.url });
    else if (target === "section") update({ ...active, image: media.url, alt: media.alt });
    else if (target === "seoImage") change({ ...site, [`seo${seoPage}Image`]: media.url });
    else if (target === "portfolio")
      return append({
        kind: "Portfolio",
        disabled: true,
        text: "",
        heading: media.alt || "",
        image: media.url,
        alt: media.alt,
      });
    else change({ ...site, [target]: media.url });
    show("Builder");
  }
  function open(target) {
    show("Builder");
    let selector=".builder article:last-child";
    if(target==="#global" || target==="#seo")selector=target==="#seo"?".settings-seo":".global-panel";
    else if(target==="#motion")selector=".motion-panel";
    else {
      const board=target==="#boards";
      const kind=board?"Hero":target;
      const idx=sections.findIndex(s=>s.kind===kind);
      if(idx<0)append({kind,heading:"",text:"",disabled:true});
      else pick(idx);
      if(board)selector=".board-panel";
    }
    requestAnimationFrame(()=>{
      const node=document.querySelector(".centre "+selector);
      if(!node)return;
      for(let el=node;el;el=el.parentElement)if(el.tagName==="DETAILS")el.open=true;
      node.scrollIntoView({block:"start"});
      (node.matches("summary")?node:node.querySelector("summary,select,input"))?.focus({preventScroll:true});
    });
  }
  const liveVersion=[versions.find(v=>v.published),overview?.live].filter(Boolean).sort((a,b)=>b._id.localeCompare(a._id))[0];


  const published=liveVersion?.content;
  const changed=sections.flatMap((s,i)=>JSON.stringify(s)!==JSON.stringify(published?.sections[i])?[s.heading||s.kind]:[]);
  const removed=Math.max(0,(published?.sections.length||0)-sections.length);
  const globalChanges=JSON.stringify({...site,sections:null})!==JSON.stringify({...published,sections:null});
  const used=new Set([site,...sections].flatMap(row=>Object.entries(row).filter(([key,v])=>v&&(assetKeys.includes(key)||/^seo[A-Z].*Image$/.test(key))).map(([,v])=>v)));
  if (contentAccess && !base)
    return (
      <div className="agency centre">
        {notice || "Loading website versions…"}
        <button onClick={() => {try{sessionStorage.removeItem(recoveryKey)}finally{logout(true)}}}>Sign out</button>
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
      {contentAccess && <div className="status-strip">
        <div><small>Public website</small><b>{liveVersion?"Live":overview?.error?"Unavailable":overview?"Default content":"Checking…"}</b></div>
        <div><small>Editor</small><b>{dirty?"Unsaved changes":versions[0] && !versions[0].published?"Draft saved":"Up to date"}</b></div>
        <div><small>Active sections</small><b>{sections.filter(s=>!s.disabled && (s.heading || s.text || s.image || s.video || s.kind==="Quotation")).length}</b></div>
        <div><small>Assets in editor</small><b>{used.size}</b></div>
      </div>}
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
        <button onClick={() => {try{sessionStorage.removeItem(recoveryKey)}finally{logout(true)}}}>Sign out</button>
      </div>
      {can("content") && ["Builder", "Products", "Preview", "History","Overview"].includes(tab) && (
        <div className="tools editor-actions">
          <button disabled={!past.length || busy} onClick={()=>travel(past,pushPast,pushFuture)}>Undo</button>
          <button disabled={!future.length || busy} onClick={()=>travel(future,pushFuture,pushPast)}>Redo</button>
          <label><input type="checkbox" checked={auto} onChange={e=>{enableAuto(e.target.checked);if(!e.target.checked){sessionStorage.removeItem(recoveryKey);recover(null)}}}/>Autosave in this tab</label>
          {recoverable && <button onClick={()=>{change(recoverable);pick(0);recover(null)}}>Recover unsaved draft</button>}
          <details><summary>Publication summary · {changed.length+removed}</summary>
          {globalChanges && <p>Site settings changed</p>}
          {changed.map((name,i)=><p key={i}>{name}</p>)}
          {!!removed && <p>{removed} fewer sections</p>}
          {!globalChanges && !removed && !changed.length && <p>Matches the published revision</p>}
          </details>
          {can("publish") && liveVersion && !liveVersion.withdrawn && <button disabled={busy || dirty} onClick={()=>{if(window.confirm("Take the public website offline? The current revision stays in History."))save(true,true)}}>Unpublish</button>}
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
      {tab==="Overview" && <Overview site={site} versions={versions} overview={overview} open={open} show={show}/>}
      {tab==="Builder" && <div className="quick-links"><button onClick={()=>open("#boards")}>Billboard Studio</button><button onClick={()=>open("#motion")}>Animation Studio</button><button onClick={()=>open("#global")}>Website settings</button><button onClick={()=>open("#seo")}>Page SEO</button></div>}
      {["Builder", "Preview"].includes(tab) && (
        <Preview paths={[...new Set(previewPaths)]}>
          {(path, mode) => <Store key={`${path}:${mode}`} draft={mode === "draft" ? { ...site, ...(logoPreview ? { logoAnimation: site.logoAnimation === "none" ? "float" : site.logoAnimation } : {}) } : undefined} publishedContent={mode === "published" ? liveVersion?.withdrawn?{withdrawn:true}:liveVersion?.content : undefined} previewPath={path} />}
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
          <details className="global-panel">
            <summary>Brand, navigation, SEO, contact & motion</summary>
            <fieldset className="introduction-studio">
              <legend>Introduction Studio</legend>
              <label><input type="checkbox" checked={site.introEnabled===true} onChange={e=>change({...site,introEnabled:e.target.checked})}/> Enable cinematic homepage introduction</label>
              <label>Introduction mode<select value={site.introMode||"cinematic"} onChange={e=>change({...site,introMode:e.target.value})}><option value="cinematic">Cinematic 3D billboard</option><option value="photo">Animated photograph</option><option value="video">Uploaded video</option></select></label>
              <div className="intro-assets">
                {[ ["introLogo","Introduction logo","image/png,image/jpeg,image/webp"], ["introPhoto","Introduction photograph","image/png,image/jpeg,image/webp"], ["introBillboardImage","Billboard advertisement","image/png,image/jpeg,image/webp"], ["introBackgroundImage","Background photograph","image/png,image/jpeg,image/webp"], ["introVideo","Background video","video/mp4"], ["introMobileImage","Mobile introduction image","image/png,image/jpeg,image/webp"], ["introModel","3D model (.glb)",".glb,model/gltf-binary"], ["introVideoPoster","Video poster","image/png,image/jpeg,image/webp"] ].map(([key,label,accept])=><div className="intro-asset" key={key} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();uploadIntroductionAsset(e.dataTransfer.files?.[0],key)}}>
                  <strong>{label}</strong>
                  {site[key] && (/video$/i.test(key) ? <video src={site[key]} poster={site.introVideoPoster||undefined} controls preload="metadata"/> : key==="introModel" ? <p>GLB model attached</p> : <img src={site[key]} alt={label+" preview"}/>)}
                  <label>Upload or drop to replace<input aria-label={`Upload ${label}`} type="file" accept={accept} disabled={!can("media")} onChange={e=>{const file=e.target.files?.[0];e.target.value="";uploadIntroductionAsset(file,key)}}/></label>
                  <button type="button" onClick={()=>{setBrandTarget(key);show("Media")}}>Choose existing from Media Library</button>
                  {site[key]&&<button type="button" onClick={()=>change({...site,[key]:""})}>Remove {label.toLowerCase()}</button>}
                </div>)}
              </div>
              <Fields fields={["introText","introDuration","introZoom","introOverlay","introLogoWidth","introPositionX","introPositionY","introBackground"]} value={site} set={change}/>
              <p className="intro-upload-status" role="status" aria-live="polite">{directUpload}</p>
              <button type="button" onClick={()=>change({...site,introPreview:!site.introPreview})}>{site.introPreview?"Hide live introduction preview":"Preview introduction"}</button>
              {site.introPreview&&<div className="intro-preview-wrap"><Introduction key={site.introMode} site={{...site,introEnabled:true}} preview /></div>}
              <button type="button" onClick={()=>change({...site,introEnabled:false,introMode:"cinematic",introDuration:3200,introZoom:104,introOverlay:0,introLogoWidth:260,introPositionX:"center",introPositionY:"center",introBackground:"#FAFAF8",introText:"",introPreview:false})}>Reset introduction settings</button>
              <small>Successful uploads appear in the Media Library. Introduction appears once per tab, never blocks site readiness and can be skipped.</small>
            </fieldset>
            <fieldset className="theme-studio">
              <legend>Global Theme Studio</legend>
              <label>Theme preset<select aria-label="Theme preset" value={site.theme || "pearl-titanium"} onChange={e=>{
                const presets={
                  "pearl-titanium":{theme:"pearl-titanium",background:"#FAFAF8",color:"#59758F",deep:"#465363",ink:"#626872",gold:"#C4C9CF"},
                  "warm-champagne":{theme:"warm-champagne",background:"#FAFAF8",color:"#59758F",deep:"#465363",ink:"#626872",gold:"#E5DAC9"},
                  "navy-copper":{theme:"navy-copper",background:"#F0F2F4",color:"#59758F",deep:"#465363",ink:"#626872",gold:"#C4C9CF"},
                  "maroon-cream":{theme:"maroon-cream",background:"#FAFAF8",color:"#59758F",deep:"#465363",ink:"#626872",gold:"#E5DAC9"},
                  custom:{theme:"custom"}
                };
                change({...site,...presets[e.target.value]});
              }}><option value="pearl-titanium">Pearl White and Titanium Silver</option><option value="warm-champagne">Warm White and Champagne</option><option value="navy-copper">Midnight Navy and Copper</option><option value="maroon-cream">Original Maroon and Cream</option><option value="custom">Custom theme</option></select></label>
              <Fields fields={["background","color","deep","ink","gold"]} value={site} set={v=>change({...site,...v,theme:"custom"})}/>
              <details open><summary>Button motion and material finish</summary>
                <label>Button animation<select value={site.buttonAnimation||"lift-shine"} onChange={e=>change({...site,buttonAnimation:e.target.value})}><option value="none">None</option><option value="lift">Soft elevation</option><option value="lift-shine">Elevation and titanium sheen</option><option value="press">Press feedback</option></select></label>
                <Fields fields={["buttonAnimationDuration","buttonAnimationIntensity","buttonElevation","buttonShadow"]} value={site} set={change}/>
                {["buttonShine","buttonRipple","buttonMagnetic","buttonArrow"].map(key=><label key={key}><input type="checkbox" checked={!!site[key]} onChange={e=>change({...site,[key]:e.target.checked})}/>{key.replace("button","")}</label>)}
                <label>Mobile button motion<select value={site.buttonMobileMotion||"press"} onChange={e=>change({...site,buttonMobileMotion:e.target.value})}><option value="press">Press feedback</option><option value="none">None</option></select></label>
                <button type="button" onClick={()=>change({...site,buttonAnimation:"lift-shine",buttonAnimationDuration:220,buttonAnimationIntensity:1,buttonElevation:4,buttonShadow:18,buttonShine:true,buttonRipple:true,buttonMagnetic:false,buttonArrow:true,buttonMobileMotion:"press"})}>Reset button motion</button>
              </details>
              <div className="theme-live" data-theme={site.theme||"pearl-titanium"} style={{background:site.background,color:site.deep,borderColor:site.ink}}><strong>Live theme preview</strong><span>{site.name||"LIMELIGHT"} · {site.tagline}</span><button type="button" style={{background:site.color,color:site.background}}>Primary action</button></div>
              <small>Theme changes are part of the current site draft. Save and publish to apply them publicly; use History to restore an earlier theme.</small>
            </fieldset>
            <Fields
              fields={Object.keys(initial).filter((k) => !["headerMode","buttonStyle","hideFloating","sections", "logo", "loginLogo", "mobileLogo", "heroLogo", "footerLogo", "favicon", "logoHeight", "logoWidth", "logoGap", "logoAlign", "mobileLogoHeight", "mobileLogoWidth", "mobileLogoGap", "mobileLogoAlign", "heroLogoHeight", "heroLogoWidth", "heroLogoGap", "heroLogoAlign", "footerLogoHeight", "footerLogoWidth", "footerLogoGap", "footerLogoAlign", "logoAnimation", "logoAnimationDuration", "logoAnimationDelay", "logoAnimationIntensity", "mobileLogoAnimation", "animationsEnabled", "pageTransition", "pageTransitionDuration", "headerLogoPosition", "headerLayout", "effect", "mobile"].includes(k))}
              value={site}
              set={change}
            />
            <div className="tools">
              <DesignOptions keys={["headerMode","portfolioMenu","cursorStyle"]} value={site} set={change}/>
              <label>Animation<select aria-label="Animation" value={site.effect || "none"} onChange={e => change({ ...site, effect: e.target.value })}>
                <option value="none">None</option><option value="rise">Fade and rise</option><option value="fade">Fade</option><option value="slide">Slide</option><option value="scale">Scale</option><option value="reveal">Reveal</option><option value="parallax">Subtle parallax</option><option value="staggered">Staggered</option><option value="light-3d">Lightweight 3D</option>
              </select></label>
              <label><input type="checkbox" checked={site.animationsEnabled !== false} onChange={(e) => change({ ...site, animationsEnabled: e.target.checked })} /> Enable website animations</label>
              <DesignOptions keys={["scene","buttonStyle","borderStyle","corners","sectionSpace","headerSpace","buttonMotion","floatingSide","floatingMode","floatMobile"]} value={site} set={change}/>
              <label>Page transition<select aria-label="Page transition" value={site.pageTransition || "fade"} onChange={(e) => change({ ...site, pageTransition: e.target.value })}><option value="none">None</option><option value="fade">Fade</option><option value="rise">Fade and rise</option></select></label>
              <label>Page transition duration<input type="number" min="100" max="1000" value={site.pageTransitionDuration || 220} onChange={(e) => change({ ...site, pageTransitionDuration: e.target.value })} /></label>
              <label>Mobile layout<select value={site.mobile || "stack"} onChange={e => change({ ...site, mobile: e.target.value })}>
                <option value="stack">Stack</option><option value="compact">Compact</option>
              </select></label>
              <label>Header layout<select value={site.headerLayout || "split"} onChange={e => change({ ...site, headerLayout: e.target.value })}><option value="split">Split</option><option value="compact">Compact</option></select></label>
              <label>Logo position<select value={site.headerLogoPosition || "left"} onChange={e => change({ ...site, headerLogoPosition: e.target.value })}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
              <details open>
                <summary>Logo fit, spacing, alignment and motion</summary>
                <Fields fields={["logoHeight", "logoWidth", "logoGap", "mobileLogoHeight", "mobileLogoWidth", "mobileLogoGap", "heroLogoHeight", "heroLogoWidth", "heroLogoGap", "footerLogoHeight", "footerLogoWidth", "footerLogoGap", "logoAnimationDuration", "logoAnimationDelay", "logoAnimationIntensity"]} value={site} set={change} />
                <div className="tools">
                  {[["logoAlign", "Header alignment"], ["mobileLogoAlign", "Mobile alignment"], ["heroLogoAlign", "Hero alignment"], ["footerLogoAlign", "Footer alignment"]].map(([key, label]) => <label key={key}>{label}<select value={site[key] || "left"} onChange={(e) => change({ ...site, [key]: e.target.value })}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>)}
                  <label>Logo animation<select aria-label="Logo animation" value={site.logoAnimation || "none"} onChange={(e) => change({ ...site, logoAnimation: e.target.value })}><option value="none">None</option><option value="fade">Fade</option><option value="float">Float</option><option value="rotate">Rotate</option><option value="pulse">Pulse</option></select></label>
                  <label>Mobile logo animation<select aria-label="Mobile logo animation" value={site.mobileLogoAnimation || "global"} onChange={(e) => change({ ...site, mobileLogoAnimation: e.target.value })}><option value="global">Use logo setting</option><option value="none">None</option><option value="fade">Fade</option><option value="float">Float</option><option value="pulse">Pulse</option></select></label>
                  <button type="button" onClick={() => setLogoPreview((v) => !v)}>{logoPreview ? "Stop logo animation preview" : "Preview logo animation"}</button>
                  {[ ["Header defaults", ["logoHeight", "logoWidth", "logoGap", "logoAlign"]], ["Mobile defaults", ["mobileLogoHeight", "mobileLogoWidth", "mobileLogoGap", "mobileLogoAlign", "mobileLogoAnimation"]], ["Hero defaults", ["heroLogoHeight", "heroLogoWidth", "heroLogoGap", "heroLogoAlign"]], ["Footer defaults", ["footerLogoHeight", "footerLogoWidth", "footerLogoGap", "footerLogoAlign"]], ["Motion defaults", ["logoAnimation", "logoAnimationDuration", "logoAnimationDelay", "logoAnimationIntensity"]] ].map(([label, keys]) => <button type="button" key={label} onClick={() => change({ ...site, ...Object.fromEntries(keys.map((key) => [key, initial[key]])) })}>Reset {label.toLowerCase()}</button>)}
                </div>
              </details>
              <div className="tools">
                {[ ["logo", "Header logo"], ["loginLogo","Login logo"], ["mobileLogo", "Mobile logo"], ["heroLogo", "Hero logo"], ["footerLogo", "Footer logo"], ["favicon", "Favicon"] ].map(([key, label]) => <button key={key} onClick={() => { setBrandTarget(key); show("Media"); }}>Choose {label}</button>)}
              </div>
            </div>
            <p>The header logo also appears on the photographic billboard unless you choose separate hero artwork. Leave phone blank to hide the call link. Use one label and path per line. Speed controls tile transitions in milliseconds. Logo height uses pixels.</p>
            <details>
              <summary className="settings-seo">Search appearance by page</summary>
              <label>Public page<select aria-label="SEO page" value={seoPage} onChange={e => setSeoPage(e.target.value)}>
                {["Home", "About", "Services", "Portfolio", "Contact", "Quote","Workshop","Materials","Experience","Faq","Videos","Terms","Privacy","Downloads"].map(page => <option key={page}>{page}</option>)}
              </select></label>
              <label><input type="checkbox" checked={site[`page${seoPage}Published`] !== false} onChange={e => change({ ...site, [`page${seoPage}Published`]: e.target.checked })} /> Publish this page when the site is published</label>
              {[ ["Title", "Page title"], ["Description", "Meta description"], ["OgTitle", "Social sharing title"], ["OgDescription", "Social sharing description"], ["Canonical", "Canonical HTTPS URL"] ].map(([key,label]) => (
                <label key={key}>{label}<input maxLength={key.includes("Description") ? 300 : 500} value={site[`seo${seoPage}${key}`] || ""} onChange={e => change({ ...site, [`seo${seoPage}${key}`]: e.target.value })} /></label>
              ))}
              <label><input type="checkbox" checked={!!site[`seo${seoPage}NoIndex`]} onChange={e => change({ ...site, [`seo${seoPage}NoIndex`]: e.target.checked })} /> Hide this page from search indexing</label>
              <button onClick={() => show("Media")}>Choose social sharing image</button>
              {site[`seo${seoPage}Image`] && <><img width="180" src={site[`seo${seoPage}Image`]} alt="Social sharing preview" /><button onClick={() => change({ ...site, [`seo${seoPage}Image`]: "" })}>Clear social image</button></>}
              <p>Only public pages can be indexed. ERP, login and administration routes stay excluded.</p>
            </details>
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
            <label><input type="checkbox" checked={!!site.staticHeader} onChange={e=>change({...site,staticHeader:e.target.checked})}/>Keep header size on scroll</label>
            {[["logo", "Header logo"], ["loginLogo","Login logo"], ["mobileLogo", "Mobile logo"], ["heroLogo", "Hero logo"], ["footerLogo", "Footer logo"], ["favicon", "Favicon"]].map(([k,label]) => site[k] && <p key={k}>{label}<img src={site[k]} height={k === "footerLogo" ? Number(site.footerLogoHeight) || 54 : k === "mobileLogo" ? Number(site.mobileLogoHeight) || 44 : Number(site.logoHeight) || 60} alt={`Current ${label.toLowerCase()}`} /><button onClick={() => change({ ...site, [k]: "" })}>Clear {label.toLowerCase()}</button></p>)}
            {["logo", "loginLogo", "mobileLogo", "heroLogo", "footerLogo", "favicon"].map(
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
              <h3>Page sections</h3><ApprovedCopy append={append}/>
              <input type="search" aria-label="Find section" placeholder="Find section" value={lookup} onChange={e=>search(e.target.value)}/>
              {sections.map((s, i) => (
                <button
                  key={i}
                  hidden={!!lookup && !(s.kind+" "+s.heading).toLowerCase().includes(lookup.toLowerCase())}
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
                <details><summary>Section presets</summary>
                  <button onClick={()=>setCopied(Object.fromEntries(styleKeys.map(k=>[k,active[k]])))}>Copy style</button>
                  <button disabled={!copied} onClick={()=>update({...active,...copied})}>Paste style</button>
                  <button onClick={()=>update(Object.fromEntries(Object.entries(active).filter(([key])=>!styleKeys.includes(key))))}>Reset style</button>
                  {initial.sections.filter(r=>["Materials","Simulator","Process","Hero","Comparison","Tour"].includes(r.kind)).map(r=><button key={r.kind} onClick={()=>append({...r,disabled:true})}>Insert hidden {r.kind}</button>)}
                  <label>Custom page slug<input value={active.page?.startsWith("/pages/")?active.page.slice(7):""} onChange={e=>update({...active,page:e.target.value?"/pages/"+e.target.value.toLowerCase().replace(/[^a-z0-9-]/g,""):""})}/></label>
                </details>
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
                  ...(["Product","Portfolio"].includes(active.kind) ? { heading: active.heading + " (copy)", slug:"", disabled:true } : {}),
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
                    ...(["Portfolio", "Product","Video"].includes(active.kind) ? ["category"] : []),
                    ...(["Portfolio", "Product"].includes(active.kind) ? ["slug"] : []),
                    "hideDesktop", "hideMobile",
                    ...(["Hero","Simulator","Materials","Process","Timeline"].includes(active.kind)?["eyebrow"]:[]),
                    ...(["Portfolio","Product"].includes(active.kind)?["metaTitle","metaDescription","place","benefits"]:[]),
                    ...(["Product","Portfolio"].includes(active.kind)?["overview","features","materials","applications","process","questions","dimensions"]:[]),
                    ...(active.kind==="About"?["historyText","expertise"]:[]),
                    ...(["Workshop","Machinery"].includes(active.kind)?["capabilities","materials","process"]:[]),
                    ...(active.kind==="Coverage"?["cities","regionMap"]:[]),
                    ...(active.kind==="Portfolio"?["challenge","solution","recce","fabrication","installation","completedWork","approvedClient","objective","execution","completed","results"]:[]),
                    ...(active.kind==="Location"?["address","coordinates","format","dimensions","illumination"]:[]),
                    ...(["Footer","Contact"].includes(active.kind)?["contactEmail","hours","coordinates","cities"]:[]),
                    ...(active.kind==="Footer"?["footerLinks","privacy","terms","credit"]:[]),
                    ...(active.kind === "Clients" ? ["logoHeight"] : []),
                    ...(active.kind === "Experience" ? ["duration"] : []),
                    ...(active.kind === "Hero" ? ["secondaryButton", "secondaryHref", "nextSlideLabel"] : []),
                  ]}
                  value={active}
                  set={update}
                />
                {["Hero","Showcase"].includes(active.kind) && <details className="board-panel">
                  <summary>Billboard artwork & lighting</summary>
                  <Fields fields={["boardText","billboardLabel","formatName","dimensions","position","scale","rotation",...(active.kind==="Hero"?["nextServiceLabel"]:[])]} value={active} set={update}/>
                  {active.kind==="Hero" && <><Fields fields={["features","environmentDuration","environmentSpeed","creativeDuration"]} value={active} set={update}/><p>Set total environmental loop duration in seconds (40–600), speed multiplier (.25–3) and creative interval in milliseconds. The scene advances automatically through sunrise, daylight, sunset and night. Reduced-motion visitors receive a static daylight scene.</p><DesignOptions keys={["quality","cityMode","cameraSpeed","trafficSpeed","curves"]} value={active} set={update}/></>}
                  <DesignOptions keys={["boardLight","boardShadow","displayFormat","boardMotion","boardMobile"]} value={active} set={update}/>
                  <label><input type="checkbox" checked={!!active.screenVideo} onChange={e=>update({...active,screenVideo:e.target.checked,backdrop:false})}/>Show selected video on the display</label>
                  <p>Use a position from −50 to 50%, scale from 0.4 to 1.6 and rotation from −65° to 65°. Selected images take precedence over board text.</p>
                  <button onClick={()=>show("Media")}>Select artwork or video</button>
                  <button onClick={()=>append({kind:"Showcase",heading:"",text:"",disabled:true})}>Add hidden format</button>
                </details>}
                {active.kind==="Video" && <DesignOptions keys={["filmQuality","filmShape"]} value={active} set={update}/>}
                {active.kind==="Tour" && <><p>Choose up to four approved views using section, beforeImage, extraImage and extraImage2. Add one caption per line.</p><Fields fields={["features"]} value={active} set={update}/></>}
                {active.kind==="Comparison" && <p>Choose the finished image for section and original for beforeImage.</p>}
                {active.kind==="Materials" && <p>Assign photos through Media using sample0 for the first row through sample7 for the eighth. One row per material. Separate name, description, finishes, applications, related service and specifications with |.</p>}
                {active.kind==="Simulator" && <Fields fields={["boardText","flatLabel","depthLabel"]} value={active} set={update}/>}
                {active.kind==="FAQ" && <p>Optional topic format · Topic::Question|Answer</p>}
                {active.kind==="Services" && <Fields fields={["overview"]} value={active} set={update}/>}
                {active.kind==="Services" && <p>Enter one overview line per service. Use a Product with the same heading as a service to replace its image and edit its detail page.</p>}
                {active.kind==="Services" && <DesignOptions keys={["serviceStyle"]} value={active} set={update}/>}
                {active.kind==="Process" && <StageEditor active={active} update={update}/>}
                {["Portfolio","Product","Gallery"].includes(active.kind) && <DesignOptions keys={["catalog"]} value={active} set={update}/>}
                {active.kind==="Clients" && <DesignOptions keys={["trustLayout","logoTone"]} value={active} set={update}/>}
                <details>
                  <summary>Layout, page and colours</summary>
                  <DesignOptions keys={["edge","shadow","outside"]} value={active} set={update}/>
                  <DesignOptions keys={[[ "Hero","About","Contact","Quotation","Timeline","Process","Footer","Product","Portfolio","Gallery" ].includes(active.kind) && "composition",...(active.kind==="Hero"?["actions"]:[]), ...(active.image || ["Product","Portfolio","Hero","Gallery"].includes(active.kind) ? ["focal","ratio"] : []),"direction","easing","pageWidth"].filter(Boolean)} value={active} set={update}/>
                  {active.kind==="Hero" && <>
                    <label>Minimum height (% of viewport)<input type="number" min="40" max="120" value={active.heroHeight??80} onChange={e=>update({...active,heroHeight:e.target.value})}/></label>
                    <label>Image shade (%)<input type="range" min="0" max="85" value={active.overlay??0} onChange={e=>update({...active,overlay:e.target.value})}/></label>
                  </>}
                  {[["desktopStill","Disable desktop motion"],["mobileStill","Disable mobile motion"],...(active.kind==="Hero"?[["hideShowcase","Hide billboard"],["backdrop","Use video as backdrop"]]:[]),...(active.kind==="Clients"?[["marquee","Slow logo marquee"]]:[])].map(([k,label])=><label key={k}><input type="checkbox" checked={!!active[k]} onChange={e=>update({...active,[k]:e.target.checked,...(k==="backdrop" && e.target.checked?{screenVideo:false}:{})})}/>{label}</label>)}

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
                      ...(["FAQ","Services"].includes(active.kind) ? ["eyebrow", "intro"] : []),
                      ...(["Portfolio", "Product", "Hero", "Clients","Showcase"].includes(active.kind)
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
                <details className="motion-panel">
                  <summary>Section animation</summary>
                  <DesignOptions keys={["trigger","replay"]} value={active} set={update}/>
                  <button onClick={()=>update({...active,animation:"global",mobileAnimation:"none",textAnimation:"none",imageAnimation:"none",mobileTextAnimation:"none",mobileImageAnimation:"none",animationDuration:650,animationDelay:0,animationIntensity:1,direction:"up",easing:"ease-out",trigger:"viewport",replay:"once",desktopStill:false,mobileStill:false,hoverEffect:"none"})}>Reset section motion</button>
                  <label>Preset<select aria-label="Section animation" value={active.animation || "global"} onChange={e => update({ ...active, animation: e.target.value })}>
                    <option value="global">Use site preset</option><option value="none">None</option><option value="fade">Fade</option><option value="slide">Slide</option><option value="scale">Scale</option><option value="reveal">Reveal</option><option value="parallax">Parallax</option><option value="staggered">Staggered</option><option value="light-3d">Lightweight 3D</option>
                  </select></label>
                  <label>Mobile animation<select aria-label="Mobile animation" value={active.mobileAnimation || "none"} onChange={e => update({ ...active, mobileAnimation: e.target.value })}><option value="none">None (recommended)</option><option value="fade">Fade</option><option value="slide">Slide</option><option value="scale">Scale</option></select></label>
                  <label>Text animation<select aria-label="Text animation" value={active.textAnimation || "none"} onChange={e => update({ ...active, textAnimation: e.target.value })}><option value="none">None</option><option value="fade">Fade</option><option value="rise">Fade and rise</option><option value="reveal">Reveal</option></select></label>
                  <label>Image animation<select aria-label="Image animation" value={active.imageAnimation || "none"} onChange={e => update({ ...active, imageAnimation: e.target.value })}><option value="none">None</option><option value="fade">Fade</option><option value="rise">Fade and rise</option><option value="scale">Scale</option></select></label>
                  <label>Mobile text animation<select aria-label="Mobile text animation" value={active.mobileTextAnimation || "none"} onChange={e => update({ ...active, mobileTextAnimation: e.target.value })}><option value="none">None</option><option value="fade">Fade</option><option value="rise">Fade and rise</option></select></label>
                  <label>Mobile image animation<select aria-label="Mobile image animation" value={active.mobileImageAnimation || "none"} onChange={e => update({ ...active, mobileImageAnimation: e.target.value })}><option value="none">None</option><option value="fade">Fade</option><option value="scale">Scale</option></select></label>
                  <label>Hover effect<select aria-label="Hover effect" value={active.hoverEffect || "none"} onChange={e => update({ ...active, hoverEffect: e.target.value })}><option value="none">None</option><option value="lift">Lift</option><option value="glow">Soft shadow</option></select></label>
                  <Fields fields={["animationDuration", "animationDelay", "animationIntensity"]} value={active} set={update} />
                  <p>Duration and delay use milliseconds. Intensity ranges from 0 to 1.5.</p>
                </details>
                {active.kind === "Quotation" && (
                  <details>
                    <summary>Quotation form labels</summary>
                    <label><input type="checkbox" checked={!!active.useBudget} onChange={e=>update({...active,useBudget:e.target.checked})}/>Ask for optional budget</label>
                    <Fields
                      fields={[
                        ...(active.useBudget?["label_budget"]:[]), "submitLabel", "chooseLabel", "areaLabel", ...(active.guided ? ["step1","step2","step3","step4","step5"]:[]),
                        ..."customer company mobile email service state city location outlet width height quantity material expected description file"
                          .split(" ")
                          .map((k) => "label_" + k),
                      ]}
                      value={active}
                      set={update}
                    />
                  </details>
                )}
                {active.kind==="Quotation" && <label><input type="checkbox" checked={!!active.guided} onChange={e=>update({...active,guided:e.target.checked})}/>Step-by-step quotation</label>}
                {["Product","Portfolio"].includes(active.kind) && <><label><input type="checkbox" checked={!!active.featured} onChange={e=>update({...active,featured:e.target.checked})}/>Feature at full width</label><p>Publish only approved details and verified results. Choose extra media for the detail page. The cover is the after image.</p></>}
                {["Timeline","Process","FAQ"].includes(active.kind) && <p>One row per line. Separate the stage or question from its description with |. Reorder lines to change sequence. Use the FAQ eyebrow as a category.</p>}
                {active.kind==="Footer" && <p>Enter one label and link per line, e.g. Services /services. Leave blank to reuse navigation.</p>}
                {active.kind === "Services" && <p>One service per line</p>}
                {active.kind === "Experience" && <p>Use a number with an optional + to animate the counter. Duration is in milliseconds.</p>}
                {active.kind === "Hero" && <p>Position uses percent, rotation uses degrees and a scale of 1 is full size. Duplicate this section to add a slide.</p>}
                <details className="section-media" open>
                  <summary>Direct section media</summary>
                  {directMediaKeys.map(key=>{
                    const source=active[key], isVideo=/video$/i.test(key), isPdf=key==="document", isModel=key==="model";
                    const target=key==="image"?"section":key;
                    return <div className="section-media-slot" key={key} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();uploadSectionAsset(e.dataTransfer.files?.[0],key)}}>
                      <strong>{key}</strong>
                      {source && (isPdf?<a href={source} target="_blank" rel="noreferrer">View PDF</a>:isVideo?<video controls preload="metadata" src={source}/> : isModel?<p>GLB model selected</p> : <img src={source} alt={key==="image"?active.alt||active.heading||"Section image":active[`${key}Alt`]||active.alt||"Section image"}/>) }
                      <label>Upload or drop to replace<input aria-label={`Upload ${key}`} type="file" accept={isPdf?"application/pdf":isModel?".glb,model/gltf-binary":isVideo?"video/mp4":"image/png,image/jpeg,image/webp"} disabled={!can("media")} onChange={e=>{const file=e.target.files?.[0];e.target.value="";uploadSectionAsset(file,key)}}/></label>
                      <button type="button" onClick={()=>{setBrandTarget(target);show("Media")}}>Choose from Media Library</button>
                      {source && <button type="button" onClick={()=>update({...active,[key]:""})}>Remove {key}</button>}
                    </div>
                  })}
                  {active.image && <>
                    <Fields fields={["imagePosition","imageFit","imageWidth","imageHeight","imageZoom","imageOpacity","imageBrightness","imageAnimation"]} value={active} set={update}/>
                    <button type="button" onClick={()=>update({...active,imagePosition:"center",imageFit:"cover",imageWidth:"",imageHeight:"",imageZoom:100,imageOpacity:100,imageBrightness:100,imageAnimation:"none",alt:""})}>Reset image settings</button>
                  </>}
                  <p role="status" aria-live="polite">{directUpload}</p>
                </details>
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
          preferredTarget={brandTarget}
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
              {v.author} · {new Date(v.createdAt).toLocaleString()} · {v.withdrawn?"Unpublished":v.published ? "Published" : "Draft"}{" "}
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
