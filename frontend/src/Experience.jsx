import {ProductCanvas} from "./ProductCanvas";
import {useState,useRef} from "react";

const finishes = ["Channel letters","Flat print","Acrylic","LED","Backlit","Front-lit","Metal","ACP","Flex","Digital display"];
const spaces = ["Shop signage","Retail storefront","Outdoor billboard","Commercial vehicle","Exhibition display","Office branding"];
const samples = ["shop","shop","outdoor","van","booth","office"];

export function Studio({section,site}) {
  const [state,set] = useState({});
  const {type=0,space=0,word=section.boardText||site.name,ink="#59758F",panel="#C4C9CF",angle=0,light=70,night=false,creative=0,panelMaterial="brushed-silver",letterMaterial="acrylic",lightColor="#FFF4DF",lightIntensity=70}=state;
  const change=patch=>set({...state,...patch});
  const images=[section.image,section.beforeImage,section.extraImage,section.extraImage2].filter(Boolean);
  const background=images[creative] || "/campaign/cards/"+samples[space]+".jpg";
  const compare=state.compare;
  function preview(type,label){
  const depth=[10,0,5,3,8,6,9,2,0,1][type];
  const glow=[5,0,3,19,23,12,0,0,0,9][type]*light/70;
  return <div className="mock" data-space={space} data-panel-material={panelMaterial} data-letter-material={letterMaterial} style={{"--size":[80,80,52,48,55,49][space]}}>
      <img loading="lazy" src={background} srcSet={!images.length && space<2?"/campaign/small/shop.jpg 420w, /campaign/cards/shop.jpg 768w":undefined} sizes="(max-width: 760px) 90vw, 65vw" alt="" style={{filter:night?"brightness(.29)":"brightness(.84)"}}/>
      <div className="sample" style={{transform:"rotateY("+angle+"deg)","--panel-color":panel,"--letter-color":ink,"--light-color":lightColor,"--light-strength":lightIntensity/100}}>
        <div style={{transformStyle:"preserve-3d",fontSize:"calc(var(--size) * "+Math.min(.105,1.02/Math.max(1,word.length))+"cqw)"}}>
          {Array.from({length:depth},(_,i)=><b aria-hidden="true" key={i} style={{transform:"translateZ("+i+"px)",color:"color-mix(in srgb,"+ink+" 62%,#344454)"}}>{word}</b>)}
          <b style={{transform:"translateZ("+depth+"px)",color:ink,textShadow:depth?"0 0 "+glow+"px "+lightColor+", 0 5px 3px #26344266":"none",filter:"brightness("+(.5+light/110)+")"}}>{word}</b>
        </div>
      </div>
      <span>{label || "Illustrative preview · "+spaces[space]}</span>
    </div>
  }
  return <div className="lab" data-comparing={!!compare}>
    {compare?<div className="side-by-side">{preview(1,section.flatLabel||"2D · Flat print")}{preview(0,section.depthLabel||"3D · Channel letters")}</div>:preview(type)}
    <div className="lab-tools">
      <label>Lettering<input value={word} maxLength={24} onChange={e=>change({word:e.target.value})}/></label>
      {[[spaces,space,"space","Placement"],[finishes,type,"type","Sign type"]].map(([rows,v,key,title])=><label key={key}>{title}<select value={v} onChange={e=>change({[key]:+e.target.value,...(key==="type"?{compare:false}:{})})}>{rows.map((r,i)=><option key={r} value={i}>{r}</option>)}</select></label>)}
      <label>Angle<input type="range" min="-45" max="45" value={angle} onChange={e=>change({angle:+e.target.value})}/></label>
      <label>Sign brightness<input type="range" min="0" max="100" value={light} onChange={e=>change({light:+e.target.value})}/></label>
      <label>Lighting colour<input type="color" value={lightColor} onChange={e=>change({lightColor:e.target.value})}/></label>
      <label>Lighting intensity<input type="range" min="0" max="100" value={lightIntensity} onChange={e=>change({lightIntensity:+e.target.value})}/></label>
      <label>Letters<input type="color" value={ink} onChange={e=>change({ink:e.target.value})}/></label>
      <label>Panel<input type="color" value={panel} onChange={e=>change({panel:e.target.value})}/></label>
      <label>Panel material<select value={panelMaterial} onChange={e=>change({panelMaterial:e.target.value})}><option value="brushed-silver">Brushed silver</option><option value="matte-white">Matte white</option><option value="champagne">Champagne</option><option value="polished-metal">Polished metal</option><option value="custom">Custom colour</option></select></label>
      <label>Letter material<select value={letterMaterial} onChange={e=>change({letterMaterial:e.target.value})}><option value="acrylic">Acrylic</option><option value="brushed-metal">Brushed metal</option><option value="polished-metal">Polished metal</option><option value="illuminated">Illuminated</option></select></label>
      <button aria-pressed={!!compare} onClick={()=>change({compare:!compare})}>{compare?"Single view":"Compare 2D and 3D"}</button>
      <button aria-pressed={night} onClick={()=>change({night:!night})}>{night?"Daylight":"Night view"}</button>
      {images.length>1 && <button onClick={()=>change({creative:(creative+1)%images.length})}>Change creative</button>}
      <button onClick={()=>set({})}>Reset preview</button>
    </div>
  </div>
}

export function Materials({text,items,section,animated}) {
  const rows=text.split("\n").filter(Boolean);
  const [selected,pick]=useState(0);
  const [model,show]=useState(false),[ready,loaded]=useState(false);
  const [title,desc,finish,use,service,spec]=(rows[selected]||rows[0]||"").split("|");
  const item=items.find(i=>i.kind==="Product" && i.heading===service);
  return <div className="material-picker">
    <div>{rows.map((row,i)=><button key={i} aria-pressed={i===selected} onClick={()=>pick(i)}>{row.split("|")[0]}</button>)}</div>
    <article>
      {animated && <button className="inspect" aria-pressed={model} onClick={()=>show(!model)}>{model?"Close preview":"Inspect finish"}</button>}
      {model && animated && <div className="swatch" data-ready={ready} data-material={title}><ProductCanvas finish={title} onReady={loaded}/><small>Illustrative finish</small></div>}
      {!model && (section["sample"+selected]||item?.image) && <img src={section["sample"+selected]||item.image} alt={item?.alt||title} loading="lazy"/>}
      <h3>{title}</h3><p>{desc}</p>
      {[[finish,"Finishes"],[use,"Applications"],[spec,"Specifications"]].map(([v,k])=>v && <p key={k}><strong>{k}</strong> · {v}</p>)}
      {service && <a href={"/request-quote?service="+encodeURIComponent(service)}>{service} ↗</a>}
    </article>
  </div>
}

export function Film({section:s}){
  const dialog=useRef(null);
  const [open,set]=useState(false);
  const [error,fail]=useState(false);
  if(!s.video) return <a href="/contact">Ask about production footage ↗</a>;
  const cloud=/^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(s.video);
  const url=cloud && s.filmQuality!=="original"?s.video.replace("/video/upload/","/video/upload/q_"+({high:"auto:best",economy:"auto:eco"}[s.filmQuality]||"auto")+"/"):s.video;
  const poster=s.image||(cloud?s.video.replace("/video/upload/","/video/upload/so_0,w_800,q_auto/").replace(/\.mp4$/i,".jpg"):"");
  return <>
    <button data-shape={s.filmShape} className="film-cover" onClick={()=>{set(true);dialog.current.showModal()}}>
      {poster && <img loading="lazy" alt="" src={poster}/>}▶ Play {s.heading}
    </button>
    <dialog ref={dialog} aria-label={s.heading} onClose={()=>set(false)}>
      <button onClick={()=>dialog.current.close()}>Close ×</button>
      {open && !error && <video controls playsInline autoPlay muted poster={poster} src={url} onError={()=>fail(true)}/>}
      {error && <p>Video unavailable. Please contact us for a copy.</p>}
      <p>{s.text}</p>
    </dialog>
  </>
}

export function Tour({section:s}){
  const [index,pick]=useState(0);
  const frames=[s.image,s.beforeImage,s.extraImage,s.extraImage2].filter(Boolean);
  if(!frames.length)return null;
  return <div className="tour">
    <img loading="lazy" src={frames[index]||frames[0]} alt={s.alt||s.heading}/>
    <div>{frames.map((src,i)=><button key={i} aria-pressed={index===i} onClick={()=>pick(i)}>
      <img loading="lazy" src={src} alt=""/>{s.features?.split("\n")[i]||"View "+(i+1)}
    </button>)}</div>
  </div>
}

export function LocationMap({point}){
  const [open,show]=useState(false);
  const [lat,lon]=String(point||"").split(",").map(Number);
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>85||Math.abs(lon)>180)return null;
  return <div className="location-map">
    <button aria-expanded={open} onClick={()=>show(!open)}>{open?"Hide map":"Load map from OpenStreetMap"}</button>
    {open && <iframe title="Service location" loading="lazy" referrerPolicy="no-referrer" src={"https://www.openstreetmap.org/export/embed.html?bbox="+[lon-.012,lat-.008,lon+.012,lat+.008].join(",")+"&layer=mapnik&marker="+lat+","+lon}/>}
  </div>
}
