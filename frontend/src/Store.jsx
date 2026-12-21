import {Studio, Materials, Film, Tour, LocationMap} from "./Experience";
import {City,Benefits} from "./City";
import { Fragment, useEffect, useState, useRef, useCallback } from "react";
import api from "./services/api";
import { area } from "../../backend/utils/area.mjs";
import "./edition.css";
import "./campaign.css";
import "./sunset.css";
import "./cinema.css";
import "./obsidian.css";
import "./titanium.css";
import { Introduction } from "./Introduction";

const illustrations = {"signage solutions":"signage","printing & display":"printing","brand identity":"branding",
  "outdoor advertising":"outdoor", signage:"signage", printing:"printing", branding:"branding"
};

import { slugify, initial, pages, itemSlug, msg } from "./storeContent";
function BrandImage({ className = "", site, variant = "logo", src, alt, style = {} }) {
  const animation = site.animationsEnabled === false ? "none" : variant === "mobileLogo" && site.mobileLogoAnimation !== "global" ? site.mobileLogoAnimation : site.logoAnimation;
  const alignment = site[`${variant}Align`] || (variant === "logo" ? site.headerLogoPosition : "left") || "left";
  return <img className={`${className} logo-motion-${animation || "none"}`} src={src} alt={alt} style={{
    "--logo-duration": `${Math.max(100, Math.min(5000, Number(site.logoAnimationDuration) || 700))}ms`,
    "--logo-delay": `${Math.max(0, Math.min(10000, Number(site.logoAnimationDelay) || 0))}ms`,
    "--logo-intensity": Math.max(0, Math.min(1.5, Number(site.logoAnimationIntensity ?? 1))),
    alignSelf: alignment === "center" ? "center" : alignment === "right" ? "flex-end" : "flex-start",
    ...style,
  }} />;
}
function findDetail(site, path) {
  const match = path.match(/^\/(services|portfolio)\/([^/]+)$/);
  if (!match) return null;
  let slug = match[2];
  try { slug = decodeURIComponent(slug); } catch { /* Use the raw route segment. */ }
  const sections = (site.sections || []).filter((section) => !section.disabled);
  const all = match[1] === "services"
    ? [...sections.filter((section) => section.kind === "Product"), ...sections.filter((section) => section.kind === "Services").flatMap((section) => section.text.split("\n").filter(Boolean).map((heading) => ({ kind: "Product", heading, text: section.overview?.split("\n")[section.text.split("\n").indexOf(heading)] || "", category: section.category || "" })))].filter((item, index, rows) => rows.findIndex((candidate) => itemSlug(candidate) === itemSlug(item)) === index)
    : sections.filter((section) => section.kind === "Portfolio");
  const item = all.find((candidate) => itemSlug(candidate) === slugify(slug));
  const related = item ? all.filter((candidate) => candidate !== item && (!item.category || candidate.category === item.category)).slice(0, 3) : [];
  return { type: match[1], item, related };
}
const safeLink = (v) => (/^(https:\/\/|\/(?![/\\])|#)/.test(v || "") ? v : "/");
function QuoteForm({ options, preview, section, query }) {
  const submission = useRef(null);
  const draftKey="limelight:quote:"+location.pathname;
  function remember(form){
    try{
      const values=Object.fromEntries(["service","width","height","quantity","material","expected","budget"].filter(k=>form.elements.namedItem(k)).map(k=>[k,form.elements.namedItem(k).value]));
      sessionStorage.setItem(draftKey,JSON.stringify(values));
      say("Saved project choices for this tab. Contact details, files and notes are excluded.");
    }catch{say("Local draft storage unavailable.")}
  }
  function restore(form){
    try{
      const values=JSON.parse(sessionStorage.getItem(draftKey));
      if(!values)return say("No saved choices in this tab.");
      for(const k of ["service","width","height","quantity","material","expected","budget"]){
        const el=form.elements.namedItem(k);
        if(el && typeof values[k]==="string" && (k!=="service"||options.includes(values[k])))el.value=values[k];
      }
      set({width:values.width,height:values.height,quantity:values.quantity});
      say("Project choices restored.");
    }catch{say("Could not restore choices.")}
  }
  const [step, advance] = useState(0), [review, summarize] = useState([]);
  const stages = ["Service", "Requirements", "Location", "Contact", "Review"].map((label,i)=>section["step"+(i+1)] || label);
  const groups = [["service"], ["description","width","height","quantity","material","expected","file",...(section.useBudget ? ["budget"]:[])], ["location","city","state","outlet"], ["customer","company","mobile","email"]];
  const guided = !!section.guided;
  const project = new URLSearchParams(query).get("project");
  function move(form, target) {
    if (target > step) {
      if (step===1) {
        const {width,height} = form.elements;
        width.setCustomValidity(!width.value && height.value ? "Enter a width in feet" : "");
        height.setCustomValidity(!height.value && width.value ? "Enter a height in feet" : "");
      }
      if (step===3) {
        const phone=form.elements.mobile;
        phone.setCustomValidity(phone.value.replace(/\D/g,"").length<7 ? "Enter at least seven digits" : "");
      }
      for (const name of groups[step]) if (!form.elements.namedItem(name).reportValidity()) return;
      if (target === 4) summarize([...new FormData(form)].map(([name,value]) => [form.elements.namedItem(name).labels[0].firstChild.textContent, typeof value === "string" ? value : value.name]).filter(([,v])=>v));
    }
    say("");
    advance(target);
    requestAnimationFrame(()=>form.querySelector("legend")?.focus());
  }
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
    if (guided && step < 4) return move(e.currentTarget,step+1);
    if (preview || busy) return;
    if(e.currentTarget.elements.file.files[0]?.size>8388608)return say("Choose a file under 8 MB.");
    const form = e.currentTarget;
    wait(true);
    try {
      const body = new FormData(form);
      submission.current ??= Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
      body.set("submissionId", submission.current);
      const reference=submission.current;
      await api.postForm("/site/enquiries", body,{onUploadProgress:({loaded,total})=>{
        if(total && form.elements.file.files.length)say("Uploading "+Math.round(loaded/total*100)+"%");
      }});
      submission.current = null;
      try{sessionStorage.removeItem(draftKey)}catch{/* Storage may be disabled. */}
      form.reset(); advance(0); summarize([]);
      set({});
      say("Thank you. Your request has been received. Reference LL-"+reference.slice(0,12).toUpperCase());
    } catch (e) {
      say(msg(e));
    } finally {
      wait(false);
    }
  }
  return (
    <form className="quote" onSubmit={submit} noValidate={guided}>
      {guided && <fieldset><legend tabIndex={-1}>{step+1} / 5 · {stages[step]}</legend><progress aria-label="Quotation progress" value={step+1} max="5" /></fieldset>}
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
        material:"Material preference",
        expected: "Expected completion",
        ...(section.useBudget ? {budget:"Estimated budget (₹, optional)"} : {}),
        description: "Project description",
        file: "Reference image or PDF (8 MB max)",
      }).map(([k, label]) => (
        <label key={k} hidden={guided && !groups[step]?.includes(k)}>
          {section["label_" + k] || label}
          {k === "service" ? (
            <select required name={k} defaultValue={new URLSearchParams(query).get("service") || ""}>
              <option value="">{section.chooseLabel || "Choose service"}</option>
              {(options.length ? options : ["General enquiry"]).map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          ) : k === "description" ? (
            <textarea name={k} maxLength={3000} defaultValue={project ? ("Project reference: "+project).slice(0,3000) : ""} />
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
                  quantity: "number", budget: "number",
                }[k] || "text"
              }
              step={k === "quantity" ? 1 : k==="budget" ? 0.01 : "any"}
              accept="image/jpeg,image/png,image/webp,application/pdf"
              pattern={k === "mobile" ? "\\+?[0-9 \\(\\)\\-]{7,22}" : undefined}
              min={k==="budget" ? 0 : k === "quantity" ? 1 : ["width","height"].includes(k) ? 0.01 : undefined}
              required={["customer", "mobile"].includes(k)}
              onChange={(e) => set({ ...estimate, [k]: e.target.value })}
            />
          )}
        </label>
      ))}
      {guided && step === 4 && <dl>{review.map(([key,v],i)=><div key={i}><dt>{key}</dt><dd>{v}</dd></div>)}</dl>}
      <output hidden={guided && ![1,4].includes(step)}>{section.areaLabel || "Estimated area"} · {total} sq ft</output>
      {guided && step>0 && <button type="button" disabled={busy} onClick={e=>move(e.currentTarget.form,step-1)}>Back</button>}
      {guided && step<4 ? <button type="submit">Continue →</button> : <button disabled={busy || preview}>
        {busy ? "Sending…" : section.submitLabel || "Send request ↗"}
      </button>}
      {!preview && guided && step<4 && <details className="quote-recovery"><summary>Project draft</summary>
        <button type="button" onClick={e=>remember(e.currentTarget.form)}>Save choices</button>
        <button type="button" onClick={e=>restore(e.currentTarget.form)}>Restore choices</button>
      </details>}
      <strong role="status">{notice}</strong>
    </form>
  );
}
function PrintStudy({index=0,label}) {
  const motif=index%4;
  return <svg viewBox="0 0 480 300" className="print-study" aria-hidden="true" fill="currentColor">
    <path d="M20 35V20H35 M445 20H460V35 M20 265V280H35 M445 280H460V265" fill="none" stroke="currentColor" />
    {motif===0 && <>
      <path d="M228 249V155h21v94m-75 1h134v3H174Z"/>
      <path d="M78 205L66 77 389 35 407 200Z" stroke="currentColor" fill="none" strokeWidth="4"/>
      <path d="M87 195L76 86 247 65 118 195Z"/>
      {Array.from({length:10},(_,i)=><path key={i} d={"M"+(136+17*i)+" 192l"+(123-7*i)+" -"+(125+i*2)} stroke="currentColor" strokeWidth="6"/>)}
    </>}
    {motif===1 && <>
      {Array.from({length:10},(_,i)=><text x={215+i*4} y={242-i*4} fontSize="220" fontFamily="Georgia" fontStyle="italic" textAnchor="middle" key={i} stroke="currentColor" fill={i===9?"currentColor":"var(--stock)"}>{label[0]?.toUpperCase()}</text>)}
      <path stroke="currentColor" strokeDasharray="4 6" d="M62 213H418M62 58H418M145 23V273M336 23V273"/>
    </>}
    {motif===2 && <>
      {[0,1,2,3].map(i=><path key={i} d={"M72 "+(162-i*27)+"l225 -40 102 92 -224 41Z"} fill={i===3?"currentColor":"var(--stock)"} stroke="currentColor" strokeWidth="3"/>)}
      <path fill="var(--stock)" d="M185 96l28 -5 38 34 54 -10 15 14 -83 15Z"/>
    </>}
    {motif===3 && <>
      {[0,1,2].map(i=><circle key={i} cx={165+i*72} cy={150} r={94} fill="none" stroke="currentColor" strokeWidth="4"/>)}
      {Array.from({length:18},(_,i)=><path key={i} d={"M"+(120+12*i)+" 214l45 -125"} stroke="currentColor" strokeWidth="3"/>)}
    </>}
  </svg>
}
function Skyline() {
  return <svg aria-hidden="true" className="skyline" viewBox="0 0 660 260" fill="currentColor">
    {[0,1].map(layer=><g key={layer} opacity={layer ? .24:.1}>
      {Array.from({length:22},(_,i)=>{
        const h=30+(i*73+layer*41)%105+(layer?0:52);
        return <svg key={i} x={i*30} y={252-h} width="30" height={h} overflow="visible">
          <path d={"M0 0h26v"+h+"H0Z"}/>
          <path d="M6 0v-7h13v7M17 -7v-12h1v12"/>
          <path d={"M6 5v"+(h-8)+"M14 5v"+(h-8)+"M21 5v"+(h-8)} stroke="var(--cream)" strokeWidth="3" strokeDasharray="5 5"/>
        </svg>
      })}
    </g>)}
    <path d="M0 254H660" stroke="currentColor"/>
  </svg>
}
function Questions({text="",intro}) {
  const [filter,set]=useState("");
  const [group,choose]=useState("");
  const rows=text.split("\n").filter(Boolean);
  const categories=[...new Set(rows.filter(r=>r.includes("::")).map(r=>r.split("::")[0]))];
  const visible=rows.filter(row=>(!group || row.startsWith(group+"::")) && row.toLowerCase().includes(filter.trim().toLowerCase()));
  return <div className="faq-list">
    {intro && <p>{intro}</p>}
    {categories.length>0 && <select aria-label="Question topic" value={group} onChange={e=>choose(e.target.value)}><option value="">All topics</option>{categories.map(c=><option key={c}>{c}</option>)}</select>}
    {rows.length>3 && <input type="search" aria-label="Search questions" placeholder="Search questions" value={filter} onChange={e=>set(e.target.value)}/>}
    {!visible.length && filter && <p role="status">No matching questions</p>}
    {visible.map((row,j)=>{const [question,...answer]=row.split("|");return <details key={row+j}><summary>{question.split("::").at(-1).trim()}</summary><p>{answer.join("|").trim()}</p></details>})}
  </div>
}
function Billboard({ s, options, site }) {
  const [index, next] = useState(0),
    [angle, rotate] = useState(0);
  const board = useRef(null);
  const interaction = site.animationsEnabled===false || s.hideShowcase || s.boardMotion==="off" ? "off" : s.boardMotion || "drag";
  const artwork = s.boardText || options[index] || s.heading;
  const canSwitch = !s.boardText && !s.image && !s.mobileImage && options.length>1;
  useEffect(()=>{
    const el=board.current;
    if(!el || interaction!=="scroll") return;
    const win=el.ownerDocument.defaultView;
    const update=()=>{
      const rect=el.getBoundingClientRect();
      if(rect.bottom>0 && rect.top<win.innerHeight && !win.matchMedia("(prefers-reduced-motion: reduce)").matches)
        rotate(Math.round((rect.top/win.innerHeight-.3)*14));
    };
    win.addEventListener("scroll",update,{passive:true});
    return ()=>win.removeEventListener("scroll",update);
  },[interaction]);
  if(s.screenVideo && s.video) return <div className="billboard film"><SafeVideo controls playsInline preload="metadata" poster={s.image} src={s.video} aria-label={s.alt||s.heading}/></div>;
  const move = (e) => {
    if (
      interaction!=="off" && !e.currentTarget.closest(".none") &&
      ((interaction==="pointer" && e.pointerType==="mouse") || (interaction==="drag" && e.currentTarget.hasPointerCapture(e.pointerId))) &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      rotate(
        Math.max(
          -38,
          Math.min(
            38,
            ((e.clientX - e.currentTarget.getBoundingClientRect().left) / e.currentTarget.offsetWidth) * 24 -
              12,
          ),
        ),
      );
  };
  return (
    <div
      ref={board} className="billboard"
      data-media={s.image || s.mobileImage ? "yes" : "no"}
      role={canSwitch||interaction!=="off"?"button":undefined}
      tabIndex={canSwitch||interaction!=="off"?0:undefined}
      onPointerLeave={()=>{if(interaction==="pointer") rotate(0)}}
      aria-description={s.image || s.mobileImage ? "Rotate display" : "Show next service"}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); }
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
      onPointerDown={(e) => {if(interaction==="drag")e.currentTarget.setPointerCapture(e.pointerId)}}
      onPointerMove={move}
      onPointerUp={() => rotate(0)}
      onClick={(e) => {
        if (canSwitch) next((index + 1) % Math.max(options.length, 1));
        else if (interaction!=="off" && !e.currentTarget.closest(".none") && !matchMedia("(prefers-reduced-motion: reduce)").matches)
          rotate(angle ? 0 : 20);
      }}
    >
      {s.image || s.mobileImage ? (
        <picture>
        {s.mobileImage && <source media="(max-width:760px)" srcSet={s.mobileImage} />}
        <ResponsiveImage fetchPriority="high" className={`image-motion-${site.animationsEnabled === false ? "none" : s.imageAnimation || "none"}`} src={s.image || s.mobileImage} sizes="(max-width: 760px) 94vw, 40vw" draggable="false" alt={s.alt || s.heading} /></picture>
      ) : (
        <>
          {site.scene!=="studio" && !s.boardText && options.length>0 && <div className="board-brand"><strong>{s.billboardLabel || site.name}</strong>{site.tagline && <span>{site.tagline}</span>}</div>}
          <svg className="poster" aria-hidden="true" viewBox="0 0 600 360" preserveAspectRatio="xMidYMid slice">
            <circle cx="455" cy="176" r="121" fill="currentColor"/>
            {Array.from({length:23},(_,i)=><path key={i} d={"M "+(164+i*15)+" 380 L "+(480+i*15)+" -20"} stroke="var(--wine)" strokeWidth={3+i*.48}/>)}
            <path d="M0 305 L600 136V360H0Z" fill="var(--wine)" opacity=".84"/>
          </svg>
          <small>{s.billboardLabel || site.name || "LIMELIGHT"} / {String(index + 1).padStart(2, "0")}</small>
          <b className={`text-motion-${site.animationsEnabled === false ? "none" : s.textAnimation || "none"}`} key={artwork}>{artwork}</b>
          <small>{canSwitch && (s.nextServiceLabel || "Next service →")}</small>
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
      <div data-tone={items[0].logoTone} data-trust={items[0].trustLayout} className={items[0].marquee ? "logos marquee" : "logos"} ref={track}>
        {items.map((t, j) => (
          <div key={j}>
            {t.image && <ResponsiveImage style={{ height: Number(t.logoHeight) || undefined, maxHeight: Number(t.logoHeight) || 100, objectFit: "contain" }} src={t.image} sizes="200px" loading="lazy" alt={t.alt || t.heading} />}
            {t.heading}
            <p>{t.text}</p>
            <Asset section={t} />
            {t.button && <a href={safeLink(t.href)}>{t.button}</a>}
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <>
          <button aria-label={site.previousLabel || "Previous client"} onClick={() => slide(-1)}>{site.previousLabel || "Previous"}</button>
          <button aria-label={site.nextLabel || "Next client"} onClick={() => slide(1)}>{site.nextLabel || "Next"}</button>
        </>
      )}
    </section>
  );
}
function Asset({ section: s }) {
  return (
    <>
      {s.video && <SafeVideo poster={s.image} style={{ maxWidth: "100%" }} controls preload={s.kind==="Hero"?"metadata":"none"} src={s.video} />}
      {s.document && (
        <a href={s.document} target="_blank" rel="noreferrer">
          {s.documentLabel || "View document ↗"}
        </a>
      )}
    </>
  );
}
function SafeVideo({src,poster,...props}){
  const [failedFor,setFailed]=useState(null),failed=failedFor===src;
  if(failed)return <div className="media-video-fallback" role="status">{poster&&<ResponsiveImage src={poster} alt="Video preview"/>}<p>Video is temporarily unavailable.</p><a href={src} target="_blank" rel="noreferrer">Try opening the video ↗</a></div>;
  const ref=(()=>{try{const u=new URL(src,location.href);return u.origin+u.pathname}catch{return "invalid-media-url"}})();
  return <video {...props} poster={poster||undefined} src={src} onError={event=>{console.error("Video media request failed",ref,event.currentTarget.error?.code);setFailed(true)}}/>;
}
function ResponsiveImage({ src, sizes = "(max-width: 760px) 100vw, 80vw", ...props }) {
  const [originalFor,setOriginal]=useState(null),[failedFor,setFailed]=useState(null);
  const original=originalFor===src,failed=failedFor===src;
  const cloudinary = typeof src === "string" && src.startsWith("https://res.cloudinary.com/") && src.includes("/image/upload/");
  const variant = (width) => cloudinary ? src.replace("/image/upload/", `/image/upload/f_auto,q_auto,w_${width},c_limit/`) : undefined;
  const ref=(()=>{try{const u=new URL(src,location.href);return u.origin+u.pathname}catch{return "invalid-media-url"}})();
  if(failed)return <span className="media-fallback" role="img" aria-label={(props.alt||"Image")+" unavailable"}>Image temporarily unavailable</span>;
  return <img decoding="async" src={src} srcSet={cloudinary&&!original ? [480, 960, 1440].map(width => `${variant(width)} ${width}w`).join(", ") : undefined} sizes={cloudinary&&!original ? sizes : undefined} {...props} onError={event=>{if(cloudinary&&!original){console.warn("Optimized media variant failed; retrying original asset",ref);setOriginal(true)}else{console.error("Media request failed",ref);setFailed(true)}props.onError?.(event)}} />;
}
function Gallery({ items, title, site, primary }) {
  const [search, find] = useState(""), [place, locate] = useState("");
  const locations = [...new Set(items.map(s=>s.place).filter(Boolean))];
  const [category, set] = useState("All"),
    [idx, open] = useState(-1);
  const swipe=useRef(null);
  const dialog = useRef(null), closeButton = useRef(null), returnFocus = useRef(null);
  const show = useCallback((value) => {
    if (value >= 0 && idx < 0) returnFocus.current = document.activeElement;
    open(value);
  }, [idx]);
  const selected = items.some(s => s.category === category) ? category : "All";
  const list = items.filter(s => (selected === "All" || s.category === selected) && (!place || s.place === place) &&
    [s.heading,s.text,s.category,s.place].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape" && idx >= 0) show(-1);
      if (e.key === "ArrowRight" && idx >= 0) show((idx + 1) % list.length);
      if (e.key === "ArrowLeft" && idx >= 0) show((idx + list.length - 1) % list.length);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [idx, list.length, show]);
  useEffect(() => {
    if (idx >= 0) closeButton.current?.focus();
    else returnFocus.current?.focus?.();
  }, [idx]);
  return (
    <section>
      {primary ? <h1>{items[0].groupTitle || title}</h1> : <h2>{items[0].groupTitle || title}</h2>}
      <div className="catalog-tools">
      <input type="search" aria-label="Search collection" placeholder="Search by name or category" value={search} onChange={e=>{find(e.target.value); open(-1)}} />
      {!!locations.length && <select aria-label="Filter by location" value={place} onChange={e=>{locate(e.target.value);open(-1)}}><option value="">All locations</option>{locations.map(l=><option key={l}>{l}</option>)}</select>}
      {["All", ...new Set(items.map((s) => s.category).filter(Boolean))].map((c) => (
        <button key={c} aria-pressed={selected === c} onClick={() => { set(c); open(-1); }}>
          {c === "All" ? site.allLabel || "All" : c}
        </button>
      ))}
      </div>
      {!list.length && <p role="status">No matches. Try another search or filter.</p>}
      <div className="tiles collection" data-layout={items[0].catalog}>
        {list.map((s, i) => (
          <div key={i} className={s.featured ? "featured" : ""} style={{"--focus":s.focal,"--ratio":s.ratio}}>
            <button className="gallery-card" onClick={() => show(i)} aria-label={`Preview ${s.heading}`}>
              {s.image && <ResponsiveImage loading="lazy" src={s.image} alt={s.alt || s.heading} sizes="(max-width: 760px) 90vw, 40vw" />}
              <small>{[s.category,s.place].filter(Boolean).join(" / ")}</small>
              <span className="gallery-card-title">{s.heading}</span>
              {s.text && <span className="gallery-card-description">{s.text}</span>}
            </button>
            <Asset section={s} />
            {s.kind === "Product" && <a href={`/services/${itemSlug(s)}`}>View service details ↗</a>}
            {s.kind === "Portfolio" && <a href={`/portfolio/${itemSlug(s)}`}>View project ↗</a>}
            {s.button && <a href={safeLink(s.href)}>{s.button}</a>}
          </div>
        ))}
      </div>
      {list[idx] && (
        <div className="viewer" onTouchStart={e=>{swipe.current=e.touches[0].clientX}} onTouchEnd={e=>{
          const dx=e.changedTouches[0].clientX-swipe.current;
          if(Math.abs(dx)>60)show((idx+list.length+(dx<0?1:-1))%list.length);
        }} role="dialog" aria-modal="true" aria-label={`${list[idx].heading} preview`} ref={dialog} onClick={e => { if (e.target === e.currentTarget) show(-1); }} onKeyDown={e => {
          if (e.key !== "Tab") return;
          const controls = dialog.current?.querySelectorAll("button");
          if (!controls?.length) return;
          if (e.shiftKey && document.activeElement === controls[0]) { e.preventDefault(); controls[controls.length - 1].focus(); }
          else if (!e.shiftKey && document.activeElement === controls[controls.length - 1]) { e.preventDefault(); controls[0].focus(); }
        }}>
          <button ref={closeButton} onClick={() => show(-1)}>{site.closeLabel || "Close ×"}</button>
          <button aria-label="Previous image" onClick={() => show((idx + list.length - 1) % list.length)}>←</button>
          <figure>
            {list[idx].image && <ResponsiveImage src={list[idx].image} alt={list[idx].alt || list[idx].heading} sizes="100vw" />}
            <figcaption>
              {list[idx].heading} · {list[idx].text}
            </figcaption>
          </figure>
          <button aria-label="Next image" onClick={() => show((idx + 1) % list.length)}>→</button>
        </div>
      )}
    </section>
  );
}
function ProjectStory({item}) {
  const [split, adjust] = useState(50);
  return <>
    {item.overview && <p className="lead-story">{item.overview}</p>}
    <dl className="case-notes">{Object.entries({approvedClient:"Client",place:"Location",completed:"Completed",objective:"Objective",challenge:"Challenge",solution:"Solution",features:"Features",benefits:"Benefits",applications:"Applications",materials:"Materials",dimensions:"Dimensions",process:"Design process",recce:"Site Recce",fabrication:"Fabrication",execution:"Execution",installation:"Installation",completedWork:"Completed work",results:"Results"}).map(([key,label])=>item[key] && <div key={key}><dt>{label}</dt><dd>{item[key]}</dd></div>)}</dl>
    {item.beforeImage && item.image && <figure className="compare">
      <div><ResponsiveImage src={item.image} alt={"After · "+item.heading} /><ResponsiveImage style={{clipPath:"inset(0 "+(100-split)+"% 0 0)"}} src={item.beforeImage} alt={"Before · "+item.heading}/></div>
      <label>Before / After <input type="range" value={split} onChange={e=>adjust(e.target.value)} /></label>
    </figure>}
    {[item.extraImage,item.extraImage2].map((url,i)=>url && <ResponsiveImage loading="lazy" key={i} src={url} alt={item.heading+" · "+(i+2)}/>)}
    {item.questions && <Questions text={item.questions}/>}
    {item.extraVideo && <SafeVideo controls preload="none" src={item.extraVideo}/>}
  </>;
}
export function Store({ draft, publishedContent, previewPath }) {
  const [expanded,expand]=useState(false);
  const [published, change] = useState(null),
    [menu, toggle] = useState(false);
  const site = draft || publishedContent || published;
  const surface = useRef(null);
  useEffect(()=>{
    const el=surface.current;
    if(!el) return;
    const win=el.ownerDocument.defaultView;
    const update=()=>el.classList.toggle("compact-scroll",win.scrollY>(el.classList.contains("compact-scroll")?32:90) && !site.staticHeader);
    update();
    win.addEventListener("scroll",update,{passive:true});
    return ()=>win.removeEventListener("scroll",update);
  },[site]);
  useEffect(()=>{
    if (!surface.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{
      target.classList.toggle("offstage",!isIntersecting);
      if (!isIntersecting && target.tagName==="VIDEO") target.pause();
    }));
    const watchMedia = () => surface.current?.querySelectorAll("video,.marquee,[class*='logo-motion-']").forEach(el=>observer.observe(el));
    watchMedia();
    const changes = new MutationObserver(records=>{
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (node.nodeType!==1) continue;
          observer.unobserve(node);
          node.querySelectorAll("video,.marquee,[class*='logo-motion-']").forEach(el=>observer.unobserve(el));
        }
      }
      if(records.some(record=>[...record.addedNodes].some(node=>node.nodeType===1))) watchMedia();
    });
    changes.observe(surface.current,{subtree:true,childList:true});
    const reveal = new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{
      if(!isIntersecting && target.dataset.replay==="repeat") target.classList.remove("in-view");
      if (isIntersecting) {
        target.classList.add("in-view");
        if(target.dataset.replay!=="repeat") reveal.unobserve(target);
      }
    }),{rootMargin:"60px"});
    surface.current.querySelectorAll(".section-grid > *").forEach(el=>reveal.observe(el));
    return ()=>{changes.disconnect();observer.disconnect();reveal.disconnect()};
  },[site,previewPath]);
  const [path, query] = previewPath ? previewPath.split("?") : [location.pathname, location.search];
  useEffect(() => {
    if (draft || publishedContent) return;
    const controller=new AbortController();
    api.get("/site", { timeout: 5000, signal:controller.signal })
      .then(r => {if(!controller.signal.aborted)change(r.data || initial)})
      .catch(() => {if(!controller.signal.aborted)change({withdrawn:true,failed:true})});
    return ()=>controller.abort();
  }, [draft,publishedContent]);
  useEffect(() => {
    if (draft || publishedContent || !site || site.withdrawn) return;
    const detail = findDetail(site, path);
    const detailType = detail?.type === "services" ? "Services" : detail?.type === "portfolio" ? "Portfolio" : "";
    const seoPage = ({ "/": "Home", "/about": "About", "/services": "Services", "/portfolio": "Portfolio", "/contact": "Contact", "/request-quote": "Quote" })[path] || detailType || path.slice(1).replace(/^./,v=>v.toUpperCase());
    const pagePublished = (!detail || !!detail.item) && (path==="/" || Object.hasOwn(pages,path) || !!detail || site.sections.some(s=>s.page===path && !s.disabled)) && site[`page${seoPage}Published`] !== false;
    const seo = (field) => (detail?.item?.["meta"+field]) || site[`seo${seoPage}${field}`];
    document.title = seo("Title") || (detail?.item?.heading ? `${detail.item.heading} · ${site.name}` : site.title);
    const setMeta = (selector, key, value) => {
      let node = document.head.querySelector(selector);
      if (!node) {
        node = document.createElement("meta");
        node.setAttribute(key, selector.includes("property=") ? selector.match(/property="([^"]+)/)[1] : selector.match(/name="([^"]+)/)[1]);
        document.head.append(node);
      }
      node.content = value || "";
    };
    setMeta('meta[name="description"]', "name", seo("Description") || detail?.item?.text || site.description);
    setMeta('meta[property="og:title"]', "property", seo("OgTitle") || seo("Title") || detail?.item?.heading || site.title);
    setMeta('meta[property="og:description"]', "property", seo("OgDescription") || seo("Description") || detail?.item?.text || site.description);
    if (detail?.item?.image || seo("Image")) setMeta('meta[property="og:image"]', "property", detail?.item?.image || seo("Image"));
    else document.head.querySelector('meta[property="og:image"]')?.remove();
    const canonical = document.head.querySelector('link[rel="canonical"]') || Object.assign(document.createElement("link"), { rel: "canonical" });
    const canonicalUrl = pagePublished ? ((!detail && seo("Canonical")) || (site.seoSiteUrl ? site.seoSiteUrl.replace(/\/$/, "") + path : "")) : "";
    if (canonicalUrl) { canonical.href = canonicalUrl; document.head.append(canonical); }
    else canonical.remove();
    if (seo("NoIndex") || !pagePublished || (detail && !detail.item)) setMeta('meta[name="robots"]', "name", "noindex,nofollow");
    else document.head.querySelector('meta[name="robots"]')?.remove();
    let structured = document.getElementById("limelight-structured-data");
    if (!structured) { structured = document.createElement("script"); structured.id = "limelight-structured-data"; structured.type = "application/ld+json"; document.head.append(structured); }
    const schema = detail?.item
      ? { "@context": "https://schema.org", "@type": detail.type === "services" ? "Service" : "CreativeWork", name: detail.item.heading, description: detail.item.text || undefined, image: detail.item.image || undefined, provider: detail.type === "services" ? { "@type": "Organization", name: site.name } : undefined }
      : { "@context": "https://schema.org", "@type": "Organization", name: site.name, description: site.description, url: site.seoSiteUrl || undefined };
    structured.textContent = JSON.stringify(schema);
    if (site.favicon) {
      const icon = document.createElement("link");
      icon.rel = "icon";
      icon.href = site.favicon;
      document.head.append(icon);
      return () => { icon.remove(); structured.remove(); };
    }
    return ()=>structured.remove();
  }, [site, draft, publishedContent, path]);
  if(site?.withdrawn)return <main className="offline"><h1>Website temporarily unavailable</h1>{site.failed && <button onClick={()=>window.location.reload()}>Try again</button>} <a href="/login">Login</a></main>;
  if (!site) return <div className="loading-screen">Loading Limelight…</div>;
  const live = site.sections.filter((s) => !s.disabled && (s.heading || s.text || s.image || s.video || s.document || s.kind === "Quotation"));
  const detail = findDetail(site, path);
  const detailType = detail?.type === "services" ? "Services" : detail?.type === "portfolio" ? "Portfolio" : "";
  const seoPage = ({ "/": "Home", "/about": "About", "/services": "Services", "/portfolio": "Portfolio", "/contact": "Contact", "/request-quote": "Quote" })[path] || detailType || path.slice(1).replace(/^./,v=>v.toUpperCase());
  const unknown=path!=="/" && !Object.hasOwn(pages,path) && !detail && !live.some(s=>s.page===path);
  const pageUnavailable = unknown || site[`page${seoPage}Published`] === false;
  const options = [
    ...new Set(
      live
        .filter((s) => ["Services", "Product"].includes(s.kind))
        .flatMap((s) => s.kind === "Product" ? [s.heading] : s.text?.split("\n") || [])
        .filter(Boolean),
    ),
  ];
  const shown = live.filter((s) =>
    pageUnavailable ? false : detail ? s.kind === "Footer" : s.page
      ? s.page === "all" || s.page === path
      : path === "/" || pages[path]?.includes(s.kind) || s.kind === "Footer",
  );
  shown.sort((a,b)=>Number(a.kind==="Footer")-Number(b.kind==="Footer"));
  if(path==="/contact") {
    const rank={Contact:0,Quotation:1,FAQ:2,Footer:4};
    shown.sort((a,b)=>(rank[a.kind]??3)-(rank[b.kind]??3));
  }
  const projects=live.filter(row=>row.kind==="Portfolio" && row.heading && site.pagePortfolioPublished!==false);
  const nav = site["navigation" + path] ?? site.navigation;
  const footerServices = options.slice(0,5).map(heading=>live.find(s=>s.kind==="Product" && s.heading===heading) || {heading});
  return (
    <main
      ref={surface} data-theme={site.theme || "pearl-titanium"} data-bmotion={site.buttonAnimation||"lift-shine"} data-shine={site.buttonShine!==false} data-ripple={site.buttonRipple!==false} data-bmobile={site.buttonMobileMotion||"press"} data-cursor={site.cursorStyle} data-header={site.headerMode} data-scene={site.scene || "sunset"} data-spacing={site.sectionSpace} data-corners={site.corners} data-action={site.buttonMotion} data-buttons={site.buttonStyle} data-lines={site.borderStyle}
      className={"store " + (site.animationsEnabled === false ? "none" : site.effect || "rise") + " " + site.mobile + " page-transition-" + (site.animationsEnabled === false ? "none" : site.pageTransition || "fade")}
      style={{
        "--wine": site.color,
        "--cream": site.background,
        "--deep":site.deep,"--ink":site.ink,"--gold":site.gold,
        "--button-duration": `${Math.max(100,Math.min(700,Number(site.buttonAnimationDuration)||220))}ms`,
        "--button-intensity": Math.max(0,Math.min(1.5,Number(site.buttonAnimationIntensity)||1)),
        "--button-elevation": `${Math.max(0,Math.min(12,Number(site.buttonElevation)||4))}px`,
        "--button-shadow": `${Math.max(0,Math.min(40,Number(site.buttonShadow)||18))}px`,
        "--speed": (Number(site.speed) || 600) + "ms",
        "--page-duration": `${Math.max(100, Math.min(1000, Number(site.pageTransitionDuration) || 220))}ms`,
        background: site.background,
        fontFamily: site.font,
      }}
    >
      <Introduction site={site} preview={!!draft && !!site.introPreview} />
      <nav aria-label="Primary" data-spacing={site.headerSpace} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)){toggle(false);expand(false)}}} onKeyDown={e=>{if(e.key==="Escape" && expanded){expand(false);e.currentTarget.querySelector(".mega-trigger[aria-expanded=true]")?.focus()} else if(e.key==="Escape" && menu){toggle(false);e.currentTarget.querySelector(".hamburger").focus()}}} className={`layout-${site.headerLayout || "split"} logo-${site.headerLogoPosition || "left"}`}>
        <a href="/" className="brand" style={{ gap: Number(site.logoGap ?? 14), alignItems: (site.logoAlign || site.headerLogoPosition) === "center" ? "center" : (site.logoAlign || site.headerLogoPosition) === "right" ? "flex-end" : "flex-start" }}>
          {site.logo || site.mobileLogo ? <>
            {site.logo ? <BrandImage site={site} className={site.mobileLogo ? "desktop-logo" : ""} style={{ height: Number(site.logoHeight) || 60, width: Number(site.logoWidth) || 200, maxHeight: 180, objectFit: "contain" }} src={site.logo} alt={site.name} /> : <span className="desktop-logo">{site.name}</span>}
            {site.mobileLogo && <BrandImage site={site} variant="mobileLogo" className="mobile-logo" style={{ height: Number(site.mobileLogoHeight) || 44, width: Number(site.mobileLogoWidth) || 160, maxHeight: 120, objectFit: "contain", marginTop: Number(site.mobileLogoGap ?? 10) }} src={site.mobileLogo} alt={site.name} />}
          </> : <>{site.name}<i className="brand-symbol" aria-hidden="true"/></>}
          {site.tagline && <small>{site.tagline}</small>}
        </a>
        <button className="hamburger" aria-expanded={menu} aria-controls="store-navigation" onClick={e=>{const nav=e.currentTarget.closest("nav");toggle(!menu);if(!menu)requestAnimationFrame(()=>nav.querySelector("#store-navigation a")?.focus())}}>
          {site.menuLabel || "Menu"}
        </button>
        <div id="store-navigation" className={menu ? "open" : ""}>
          {nav.split("\n").map((line, i) => {
            const parts = line.trim().split(" "),
              href = parts.pop();
            return (
              <Fragment key={i}><a href={safeLink(href)} aria-current={href === path || (href!=="/" && path.startsWith(href+"/")) ? "page" : undefined} onClick={() => toggle(false)}>
                {parts.join(" ")}
              </a>
              {href==="/services" && options.length>0 && <>
                <button className="mega-trigger" aria-label="Service menu" aria-expanded={expanded===href} onClick={()=>expand(expanded===href?false:href)}>⌄</button>
                {expanded===href && <div className="mega">{options.map(name=>{
                  const item=live.find(r=>r.kind==="Product" && r.heading===name);
                  return <a key={name} href={"/services/"+itemSlug(item||{heading:name})}>{name} ↗</a>
                })}</div>}
              </>}
              {href==="/portfolio" && site.portfolioMenu!=="hide" && projects.length>0 && <>
                <button className="mega-trigger" aria-label="Portfolio menu" aria-expanded={expanded===href} onClick={()=>expand(expanded===href?false:href)}>⌄</button>
                {expanded===href && <div className="mega">{projects.slice(0,8).map(p=><a key={itemSlug(p)} href={"/portfolio/"+itemSlug(p)}>{p.heading} ↗</a>)}</div>}
              </>}
              </Fragment>
            );
          })}
          {site.phone && <a className="nav-phone" href={`tel:${site.phone.replace(/[^+\d]/g, "")}`}>{site.phoneLabel && site.phoneLabel + " "}{site.phone}</a>}
          {site.navQuoteLabel && <a className="nav-quote" href={safeLink(site.navQuoteHref)} onClick={() => toggle(false)}>{site.navQuoteLabel}</a>}
        </div>
      </nav>
      {pageUnavailable && <section className="public-detail" role="status"><h1>{unknown?"404 · Page not found":"Page unavailable"}</h1><a href="/">Return to the homepage</a></section>}
      {!pageUnavailable && detail && <section className="public-detail">
        <a href="/">Home</a> / <a href={detail.type === "services" ? "/services" : "/portfolio"}>← Back to {detail.type}</a>
        {detail.item ? <>
          {detail.item.image && <ResponsiveImage fetchPriority="high" style={{objectPosition:detail.item.focal}} src={detail.item.image} alt={detail.item.alt || detail.item.heading} sizes="(max-width: 1100px) 100vw, 1100px" />}
          {!detail.item.image && illustrations[detail.item.heading.toLowerCase()] ? <img src={"/campaign/cards/"+illustrations[detail.item.heading.toLowerCase()]+".jpg"} alt=""/> : !detail.item.image && <PrintStudy index={Math.max(0,options.indexOf(detail.item.heading))} label={detail.item.heading}/>}
          <small>{detail.item.category || (detail.type === "services" ? "Service" : "Project")}</small>
          <h1>{detail.item.heading}</h1>
          {detail.item.text && <p>{detail.item.text}</p>}
          <Asset section={detail.item} />
          <ProjectStory item={detail.item} />
          {detail.type === "portfolio" && <a className="detail-quote" href={"/request-quote?project="+encodeURIComponent(detail.item.heading)}>Request a quotation ↗</a>}
          {detail.item.button && <a href={safeLink(detail.item.href)}>{detail.item.button}</a>}
          {detail.type === "services" && live.filter(t=>t.kind==="Portfolio" && t.category && t.category===detail.item.category).map(t=><a key={itemSlug(t)} href={"/portfolio/"+itemSlug(t)}>Related project · {t.heading}</a>)}
          {detail.type === "services" && <a className="detail-quote" href={`/request-quote?service=${encodeURIComponent(detail.item.heading)}`}>Request a quotation ↗</a>}
          {detail.related.length > 0 && <div className="related-items"><h2>Related {detail.type}</h2>{detail.related.map(item => <a key={item.heading} href={`/${detail.type}/${itemSlug(item)}`}>{item.heading} ↗</a>)}</div>}
        </> : <><h1>Page not found</h1><a href={detail.type === "services" ? "/services" : "/portfolio"}>Return to {detail.type}</a></>}
      </section>}
      {!pageUnavailable && !shown.some((s) => s.kind === "Portfolio") && path === "/portfolio" && (
        <section className="portfolio-invite">
          <figure><img src="/campaign/cards/branding.jpg" alt="Illustrative reception signage"/><figcaption>Illustrative concept · Brand identity</figcaption></figure>
          <h1>{site.portfolioTitle || "Portfolio"}</h1>
          <a href="/contact">{site.portfolioEmpty || "Contact us for project examples ↗"}</a>
        </section>
      )}
      {!detail && !pageUnavailable && path!=="/portfolio" && !shown.some(r=>r.kind!=="Footer") && <section className="public-detail"><h1>{path.slice(1).replaceAll("-"," ")}</h1><p>Contact us for the latest information.</p><a href="/contact">Contact us ↗</a></section>}
      <div className="section-grid" data-path={path}>
        {shown.map((s, i) => {
          const Heading = !detail && !shown.some(row=>row.kind==="Hero") && i===0 ? "h1" : "h2";
          const kind = s.kind,
            group = shown.filter((t) => t.kind === kind && t.group === s.group);
          if (["Portfolio", "Product", "Gallery", "Clients", "Hero","Showcase"].includes(kind) && group[0] !== s) return null;
          const style = {
            "--focus": s.focal || "center",
            "--veil": s.background || site.background,
            "--ratio": s.ratio || "16 / 10",
            "--ease": s.easing || "ease-out",
            "--shift": s.direction === "down" ? "-28px" : "28px",
            "--overlay": (Number(s.overlay)||0)/100,
            "--hero-height": (Number(s.heroHeight)||80)+"svh",
            "--actions": s.actions || "start",
            gridColumn: "span " + Math.min(12, Math.max(1, parseInt(s.columns) || 12)),
            outline:({fine:"1px solid var(--wine)",strong:"3px solid var(--wine)",none:"none"})[s.edge],
            border:s.edge==="none"?"none":undefined,
            marginBlock:({small:"12px",large:"36px"})[s.outside],
            boxShadow:({soft:"var(--drop)",deep:"0 20px 56px #26031135"})[s.shadow],
            backgroundColor: s.background || undefined,
            color: s.foreground || undefined,
            fontFamily: s.font || undefined,
            textAlign: s.align || undefined,
            "--section-image-position":s.imagePosition||"center",
            "--section-image-fit":s.imageFit||"cover",
            "--section-image-opacity":Number(s.imageOpacity??100)/100,
            "--section-image-brightness":`${Number(s.imageBrightness??100)}%`,
            "--section-image-width":s.imageWidth?`${Math.min(3000,Number(s.imageWidth))}px`:undefined,
            "--section-image-height":s.imageHeight?`${Math.min(3000,Number(s.imageHeight))}px`:undefined,
            "--gutter":s.pageWidth==="wide"?"4vw":s.pageWidth==="narrow"?"12vw":undefined,
            "--section-padding": s.padding !== "" && s.padding != null ? Math.min(240, Math.max(0, Number(s.padding))) + "px" : site.sectionSpace==="compact"?"38px":site.sectionSpace==="spacious"?"108px":undefined,
            "--wine": s.accent || site.color,
            "--motion-duration": `${Math.max(100, Math.min(3000, Number(s.animationDuration) || 650))}ms`,
            "--motion-delay": `${Math.max(0, Math.min(2000, Number(s.animationDelay) || 0))}ms`,
            "--motion-intensity": Math.max(0, Math.min(1.5, Number(s.animationIntensity ?? 1))),
          };
          const motionClass = [s.trigger==="load"?"on-load":"","composition-"+(s.composition||"split"), s.desktopStill ? "desktop-still" : "", s.mobileStill ? "mobile-still" : "",site.animationsEnabled === false ? "" : s.animation && s.animation !== "global" ? `motion-${s.animation}` : "", site.animationsEnabled === false ? "" : s.mobileAnimation && s.mobileAnimation !== "global" ? `mobile-motion-${s.mobileAnimation}` : "", s.hoverEffect && s.hoverEffect !== "none" ? `hover-${s.hoverEffect}` : "", s.hideDesktop ? "hide-desktop" : "", s.hideMobile ? "hide-mobile" : ""].filter(Boolean).join(" ");
          const anchor = s.anchor || kind;
          if (["Portfolio", "Product", "Gallery"].includes(kind))
            return (
              <div key={i} data-replay={s.replay} id={anchor} style={style} className={motionClass}>
                <Gallery primary={Heading==="h1"} items={group} site={site} title={kind === "Product" ? site.productTitle || "Products" : site.portfolioTitle || "Portfolio"} />
              </div>
            );
          if (kind === "Hero" || kind==="Showcase")
            return (
              <div key={i} data-replay={s.replay} id={anchor} style={style} className={motionClass}>
                <Hero showcase={kind==="Showcase"} items={group} options={options} site={site} />
                {kind==="Hero" && s.features && <Benefits text={s.features}/>}
              </div>
            );
          if (kind === "Clients")
            return (
              <div key={i} data-replay={s.replay} id={anchor} style={style} className={motionClass}>
                <Clients items={group} site={site} title={site.clientTitle || "Our clients"} />
              </div>
            );
          return (
            <section key={i} data-replay={s.replay} style={style} className={`${kind} ${motionClass}`} data-film={kind==="Video" && s.video && !s.columns?"auto":undefined} data-picture={s.image?"yes":undefined} id={s.anchor || kind}>
              {s.eyebrow && <small className="section-eyebrow">{s.eyebrow}</small>}
              {kind === "Experience" || kind === "Statistics" ? <Experience heading={s.heading} duration={Number(s.duration) || 800} effect={site.animationsEnabled === false ? "none" : site.effect} /> : <Heading className={`text-motion-${site.animationsEnabled === false ? "none" : s.textAnimation || "none"} mobile-text-${site.animationsEnabled === false ? "none" : s.mobileTextAnimation || "none"}`}>{kind==="Services" && s.heading.endsWith(" Solutions") ? <>{s.heading.slice(0,-9)}<em>Solutions</em></> : s.heading}</Heading>}
              {!(kind==="Video" && s.video) && (s.video || s.document) && <div className={`image-motion-${site.animationsEnabled === false ? "none" : s.imageAnimation || "none"} mobile-image-${site.animationsEnabled === false ? "none" : s.mobileImageAnimation || "none"}`}><Asset section={s} /></div>}
              {!["Simulator","Tour","Comparison"].includes(kind) && !(kind==="Video" && s.video) && s.image && <div style={{overflow:"hidden"}} className={`image-motion-${site.animationsEnabled === false ? "none" : s.imageAnimation || "none"} mobile-image-${site.animationsEnabled === false ? "none" : s.mobileImageAnimation || "none"}`}><ResponsiveImage loading="lazy" src={s.image} alt={s.alt || s.heading} sizes="(max-width: 760px) 100vw, 80vw" style={{objectPosition:s.imagePosition||"center",objectFit:s.imageFit||"cover",opacity:Number(s.imageOpacity??100)/100,filter:`brightness(${Number(s.imageBrightness??100)}%)`,transform:`scale(${Math.min(180,Math.max(100,Number(s.imageZoom)||100))/100})`,transformOrigin:s.imagePosition||"center",width:s.imageWidth?`${s.imageWidth}px`:undefined,height:s.imageHeight?`${s.imageHeight}px`:undefined}} /></div>}
              {kind==="Services" && s.intro && <p className="service-intro">{s.intro}</p>}
              {kind==="Tour" && <Tour section={s}/>}
              {kind==="Comparison" && s.beforeImage && s.image && <ProjectStory item={{heading:s.heading,image:s.image,beforeImage:s.beforeImage}}/>}
              {kind==="Simulator" && <Studio section={s} site={site}/> }
              {kind==="Video" && s.video && <>{s.category && <small>{s.category}</small>}<Film section={s}/></>}
              {kind==="Materials" ? <Materials text={s.text} items={live} section={s} animated={site.animationsEnabled!==false}/> : kind === "FAQ" ? (
                <><Questions text={s.text} intro={s.intro}/>{!s.button && site.navQuoteLabel && <a href={safeLink(site.navQuoteHref)}>{site.navQuoteLabel}</a>}</>
              ) : ["Timeline","Process"].includes(kind) ? (
                <ol className="timeline">{s.text.split("\n").filter(row=>row && !row.startsWith("~ ")).map((row, j) => { const [date, ...description] = row.split("|"); return <li key={j} style={{"--stage-index":Math.min(j,12)}}><strong>{date.trim()}</strong><span>{description.join("|").trim()}</span></li>; })}</ol>
              ) : kind === "Services" ? (
                <ServiceCards site={site} className={"tiles service-prints "+(s.serviceStyle||"posters")}>
                  {s.text.split("\n").filter(Boolean).map((o,j)=>{
                    const service=live.find(t=>t.kind==="Product" && t.heading.toLowerCase()===o.trim().toLowerCase());
                    const illustration = s.serviceStyle==="photos" && Object.hasOwn(illustrations,o.trim().toLowerCase()) && illustrations[o.trim().toLowerCase()];
                    const link=<a key={j} href={"/services/"+(service?itemSlug(service):slugify(o))}>
                      {service?.image ? <ResponsiveImage loading="lazy" src={service.image} alt={service.alt||o} sizes="(max-width:760px) 94vw,35vw"/> : illustration ? <img className={"study-"+illustration} loading="lazy" decoding="async" alt="" width="768" height="512" sizes="(max-width:1100px) 45vw,23vw" srcSet={"/campaign/small/"+illustration+".jpg 420w, /campaign/cards/"+illustration+".jpg 768w"} src={"/campaign/cards/"+illustration+".jpg"}/> : <PrintStudy index={j} label={o}/>}
                      <span>{o}</span><span aria-hidden="true">↗</span>
                    </a>;
                    if(path!=="/services" || s.serviceStyle!=="photos")return link;
                    return <div className="service-choice" key={j}>{link}
                      <p>{service?.text || s.overview?.split("\n")[j]}</p>
                      <a className="enquire" href={"/request-quote?service="+encodeURIComponent(o)}>Request a quote ↗</a>
                    </div>
                  })}
                </ServiceCards>
              ) : (
                <div className={`text-motion-${site.animationsEnabled === false ? "none" : s.textAnimation || "none"} mobile-text-${site.animationsEnabled === false ? "none" : s.mobileTextAnimation || "none"}`}><p>{s.text}</p></div>
              )}
              {s.button && <a href={safeLink(s.href)}>{s.button}</a>}
              {kind === "Quotation" && (
                <QuoteForm options={options} preview={!!draft || !!previewPath} query={query} section={s} />
              )}
              {["Workshop","Machinery","Coverage","About"].includes(kind) && <>
                {[s.historyText,s.expertise,s.capabilities,s.materials,s.process,s.cities].map((value,n)=>value && <p key={n} className="production-note">{value}</p>)}
                {s.regionMap && <a href={safeLink(s.regionMap)}>View map ↗</a>}
                {kind==="Coverage" && live.filter(t=>t.kind==="Portfolio" && t.place && (s.cities||"").split(/[,\n]/).map(c=>c.trim().toLowerCase()).includes(t.place.trim().toLowerCase())).map(t=><a key={itemSlug(t)} href={"/portfolio/"+itemSlug(t)}>{t.heading} ↗</a>)}
              </>}
              {["Location","Contact","Footer"].includes(kind) && s.coordinates && <LocationMap point={s.coordinates}/>}
              {kind==="Location" && <div>{[s.address,s.coordinates,s.format,s.dimensions,s.illumination].filter(Boolean).map((v,i)=><p key={i}>{v}</p>)}<a href={"/request-quote?project="+encodeURIComponent(s.heading)}>Enquire about this location ↗</a></div>}
              {["Contact","Footer"].includes(kind) && <address>
                {site.phone && <a href={"tel:"+site.phone.replace(/[^+\d]/g,"")}>{site.phone}</a>}
                {s.contactEmail && <a href={"mailto:"+s.contactEmail}>{s.contactEmail}</a>}
                {s.hours && <span>{s.hours}</span>}
                {s.cities && <span>{s.cities}</span>}
                {kind==="Contact" && site.social && <a href={safeLink(site.social)}>{site.socialLabel || "Social ↗"}</a>}
              </address>}
              {kind === "Contact" && site.whatsapp && site.hideFloating && <a href={"https://wa.me/"+site.whatsapp.replace(/\D/g,"")}>WhatsApp</a>}
              {kind === "Contact" && site.maps && (
                <a href={safeLink(site.maps)}>{site.mapLabel || "Google Maps ↗"}</a>
              )}
              {kind === "Footer" && (
                <div>
                  {site.footerLogo && <BrandImage site={site} variant="footerLogo" src={site.footerLogo} alt={site.name} style={{ height: Number(site.footerLogoHeight) || 54, width: Number(site.footerLogoWidth) || 180, maxHeight: 120, objectFit: "contain", marginBottom: Number(site.footerLogoGap ?? 12), marginInline: site.footerLogoAlign === "center" ? "auto" : site.footerLogoAlign === "right" ? "auto 0" : "0 auto" }} />}
                  {["/about","/services","/portfolio"].includes(path) && site.navQuoteLabel && site.pageQuotePublished!==false && <a className="footer-quote" href={safeLink(site.navQuoteHref)}>{site.navQuoteLabel}</a>}
                  <div className="footer-links">{(s.footerLinks || nav).split("\n").filter(Boolean).map((line,i)=>{
                    const parts=line.trim().split(" "), url=parts.pop();
                    return <a key={i} href={safeLink(url)}>{parts.join(" ")}</a>
                  })}</div>
                  {footerServices.length>0 && <div className="footer-links">{footerServices.map(item=><a key={itemSlug(item)} href={"/services/"+itemSlug(item)}>{item.heading}</a>)}</div>}
                  {s.privacy && <a href={safeLink(s.privacy)}>Privacy policy</a>}{" "}
                  {s.terms && <a href={safeLink(s.terms)}>Terms</a>}{" "}
                  <small>{s.credit || ("© "+new Date().getFullYear()+" "+site.name)}</small>
                  {site.social && <a href={safeLink(site.social)}>{site.socialLabel || "Social ↗"}</a>}{" "}
                  <a className="footer-login" href="/login">Login</a>
                </div>
              )}
            </section>
          );
        })}
      </div>
      {!site.hideFloating && (
        <a
          className="floating" data-side={site.floatingSide} data-mobile={site.floatMobile}
          href={site.floatingMode==="phone" && site.phone ? "tel:"+site.phone : site.floatingMode==="contact" ? "/contact" : site.whatsapp && site.floatingMode!=="quote" ? "https://wa.me/" + site.whatsapp.replace(/\D/g, "") : "/request-quote"}
        >
          {site.floatingLabel || (site.floatingMode==="phone" && site.phone ? "Call us" : site.floatingMode==="contact" ? "Contact" : site.whatsapp && site.floatingMode!=="quote" ? "WhatsApp" : "Enquire ↗")}
        </a>
      )}
    </main>
  );
}
function Hero({ items, options, site, showcase }) {
  const [i, set] = useState(0),
    s = items[i] || items[0];
  return (
    <section className={showcase?"Hero studio-show":"Hero"} style={{"--veil":s.background || site.background}} data-sunset={!showcase && !s.hideShowcase && !(s.video && s.backdrop) && site.scene!=="studio" ? "yes" : undefined}>
      {s.video && s.backdrop && <SafeVideo aria-label={s.alt || s.heading} className="backdrop" muted playsInline loop controls preload="metadata" poster={s.image} src={s.video}/>}
      <div>
        {site.heroLogo && <BrandImage site={site} variant="heroLogo" className="hero-logo" style={{ height: Number(site.heroLogoHeight) || 72, width: Number(site.heroLogoWidth) || 240, marginBottom: Number(site.heroLogoGap ?? 14), objectFit: "contain", marginInline: site.heroLogoAlign === "center" ? "auto" : site.heroLogoAlign === "right" ? "auto 0" : "0 auto" }} src={site.heroLogo} alt={site.name} />}
        <Asset section={s.backdrop || s.screenVideo ? {...s,video:""} : s} />
        {s.eyebrow && <small className="kicker">{s.eyebrow}</small>}
        {items[0].groupTitle && <small>{items[0].groupTitle}</small>}
        {showcase ? <h2>{s.heading}</h2> : <h1 className={`text-motion-${site.animationsEnabled === false ? "none" : s.textAnimation || "none"} mobile-text-${site.animationsEnabled === false ? "none" : s.mobileTextAnimation || "none"}`}>{s.heading.includes(". ") ? <>{s.heading.slice(0,s.heading.indexOf(". ")+1)} <em>{s.heading.slice(s.heading.indexOf(". ")+2)}</em></> : s.heading}</h1>}
        <p className={`text-motion-${site.animationsEnabled === false ? "none" : s.textAnimation || "none"} mobile-text-${site.animationsEnabled === false ? "none" : s.mobileTextAnimation || "none"}`}>{s.text.split("\n\n").map((part,n)=><span key={n} className={n?"continuation":undefined}>{n===1 && s.text.includes("Based in Bhagalpur") && <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fillRule="evenodd" d="M12 23C9 19 3 13 3 9a9 9 0 1 1 18 0c0 4-6 10-9 14Zm0-10a4 4 0 1 0 0-8 4 4 0 1 0 0 8Z"/></svg>}{part}</span>)}</p>
        {showcase && <div className="format-selector">{items.map((item,j)=><button key={j} aria-pressed={s===item} onClick={()=>set(j)}>{item.formatName||item.heading}</button>)}</div>}
        <div className="hero-actions">
        {showcase && <a href={"/request-quote?project="+encodeURIComponent(s.heading)}>{site.navQuoteLabel || "Request a quotation"}</a>}
        {s.button && <a href={safeLink(s.href)}>{s.button}<span aria-hidden="true"/></a>}
        {s.secondaryButton && s.secondaryHref && <a className="secondary-action" href={safeLink(s.secondaryHref)}>{s.secondaryButton}</a>}
        </div>
        {!showcase && items.length > 1 && <button onClick={() => set((i + 1) % items.length)}>{s.nextSlideLabel || "Next →"}</button>}
      </div>
      {!s.hideShowcase && !showcase && site.scene!=="studio" && !s.video && !s.screenVideo && (!s.displayFormat || s.displayFormat==="billboard") && (!s.composition || s.composition==="split") && (!s.mobileImage || s.image) && s.cityMode!=="studio" ? <City key={i} site={site} s={s} options={options}/> : !s.hideShowcase && <div className="stage" data-light={s.boardLight} data-mobile={s.boardMobile} data-shadow={s.boardShadow} data-format={s.displayFormat} style={{"--ratio":s.ratio || (!showcase && site.scene!=="studio" ? "1.87" : undefined),"--focus":s.focal,"--overlay":(Number(s.overlay)||0)/100}}>
        <Skyline/>
        <div className="mast" aria-hidden="true"><i/><i/></div>
        <Billboard key={i} s={s} options={showcase?[]:options} site={site} />
        <div className="lamps" aria-hidden="true"><i/><i/><i/><i/><i/></div>
        {(s.dimensions||s.formatName) && <small className="dimensions">{[s.formatName,s.dimensions].filter(Boolean).join(" / ")}</small>}
      </div>}
    </section>
  );
}

function ServiceCards({children,site,className}) {
  const [offset,set]=useState(0);
  const count=children.length;
  const start=offset%count || 0;
  return <>
    {className.endsWith("photos") && count>1 && <aside className="card-controls">
      <button aria-label={site.previousLabel || "Previous"} onClick={()=>set((start+count-1)%count)}>←</button>
      <button aria-label={site.nextLabel || "Next"} onClick={()=>set((start+1)%count)}>→</button>
    </aside>}
    <div className={className}>{children.slice(start).concat(children.slice(0,start))}</div>
  </>
}
