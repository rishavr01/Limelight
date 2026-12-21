import {ProductCanvas} from "./ProductCanvas";
import { useState,useRef,useEffect } from "react";
import { BadgeCheck, Zap, MapPin, Users, Sunrise, Sun, MoonStar } from "lucide-react";

export function Benefits({ text }) {
  return <aside className="benefits">{text.split("\n").filter(Boolean).map((row,i)=>{
    const Icon=[BadgeCheck,Zap,MapPin,Users][i%4];
    const [title,...detail]=row.split("|");
    return <div key={i}><Icon aria-hidden size={34} strokeWidth={1.5}/><div><strong>{title}</strong>{detail.join("|")}</div></div>
  })}</aside>
}

export function City({ site, s, options }) {
  const [index,set]=useState(0);
  const root=useRef(null);
  const [override,light]=useState("");
  const [ready,loaded]=useState(false);
  const sky=override||s.environment||"sunset";
  const timeOfDay=sky==="sunset"?"morning":sky;
  useEffect(()=>{
    const el=root.current, doc=el.ownerDocument, win=doc.defaultView, parent=el.closest(".Hero");
    const reduce=win.matchMedia("(prefers-reduced-motion: reduce)");
    let visible=true,frame=0,last=0,slow=0,count=0;
    function sync(){
      const still=site.animationsEnabled===false || s.boardMotion==="off" || reduce.matches || (win.innerWidth<=760 && (s.mobileStill || s.boardMobile==="static")) || (win.innerWidth>760 && s.desktopStill);
      const low=win.innerWidth<760 || win.navigator.connection?.saveData || win.navigator.hardwareConcurrency<4;
      el.dataset.quality=still?"static":!s.quality || s.quality==="auto" ? low || slow>12?"low":"balanced":s.quality;
      el.dataset.paused=String(!visible || doc.hidden);
      win.cancelAnimationFrame(frame);
      last=0;
      if(el.dataset.quality==="balanced" && visible && !doc.hidden && count<60)frame=win.requestAnimationFrame(measure);
    }
    function measure(now){
      if(last && now-last>32)slow++;
      last=now;
      if(++count<60)frame=win.requestAnimationFrame(measure);
      else sync();
    }
    function move(event){
      if(!visible || doc.hidden || ["static","low"].includes(el.dataset.quality))return;
      const rect=parent.getBoundingClientRect();
      if(s.boardMotion==="drag"&&!event.buttons)return;
      const x=s.boardMotion==="scroll"?-rect.top/rect.height:event.clientX/rect.width-.5;
      const strength=({ultra:12,high:9,balanced:5})[el.dataset.quality]||5;
      el.style.setProperty("--drift",Math.min(1,Math.max(-1,x))*strength+"px");
    }
    const observer=new win.IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    observer.observe(el);
    const source=s.boardMotion==="scroll"?win:parent;
    const event=s.boardMotion==="scroll"?"scroll":"pointermove";
    if(s.boardMotion!=="off")source.addEventListener(event,move,{passive:true});
    doc.addEventListener("visibilitychange",sync);
    reduce.addEventListener("change",sync);
    win.addEventListener("resize",sync);
    sync();
    return ()=>{
      observer.disconnect();win.cancelAnimationFrame(frame);
      source.removeEventListener(event,move);doc.removeEventListener("visibilitychange",sync);
      reduce.removeEventListener("change",sync);win.removeEventListener("resize",sync);
    }
  },[s,site.animationsEnabled]);
  const slides=[s.image || s.boardText || site.logo || site.name, s.beforeImage || options[0], s.extraImage || options[1]].filter(Boolean);
  const current=slides[index] || slides[0];
  const photo=[s.image,site.logo,s.beforeImage,s.extraImage].includes(current);
  return <>
    <div ref={root} className="stage city" data-environment={sky} data-time={timeOfDay} data-shadow={s.boardShadow} data-camera={s.cameraSpeed} data-traffic={s.trafficSpeed} data-mobile={s.boardMobile} data-light={s.boardLight} data-motion={s.boardMotion}>
      <div className="camera" style={s.extraImage2 ? {backgroundImage:'url("'+s.extraImage2+'")'} : undefined}>
        <div className="haze" aria-hidden="true"/>
        <div className="art" data-rendered={ready && index===0} key={current} style={{translate:(Number(s.position)||0)+"%",scale:Number(s.scale)||1,rotate:(Number(s.rotation)||0)+"deg"}}>
          {s.model && index===0 && site.animationsEnabled!==false && !s.desktopStill && s.boardMotion!=="off" && <ProductCanvas src={s.model} night={sky==="night"} quality={s.quality} onReady={loaded}/>}
          {photo ? <picture>{!index && s.mobileImage && <source media="(max-width:760px)" srcSet={s.mobileImage}/>}<img src={current} alt={s.alt || site.name}/></picture> :
          <div className="board-brand"><strong>{index ? current : s.billboardLabel || current}</strong>{!index && <span>{site.tagline}</span>}</div>}
        </div>
      </div>
    </div>
    {s.lightingPicker!=="hide" && <div className="sky-switch" role="group" aria-label="Billboard time of day" data-selected={timeOfDay}>{["morning","day","night"].map((v,i)=>{const Icon=[Sunrise,Sun,MoonStar][i];const actual=v==="morning"?"sunset":v;return <button key={v} className={"time-"+v} aria-label={"Preview "+v} aria-pressed={timeOfDay===v} onClick={()=>light(actual)}><Icon aria-hidden size={19}/><span>{v[0].toUpperCase()+v.slice(1)}</span></button>})}</div>}
    {slides.length>1 && <aside className="slide-picker">{slides.map((label,i)=><button key={i} aria-pressed={index===i} onClick={()=>set(i)}>0{i+1}</button>)}</aside>}
    {s.curves!=="hidden" && <svg className="ribbons" viewBox="0 0 1536 130" preserveAspectRatio="none" aria-hidden="true">
      <path fill="var(--wine)" d="M0 8Q42 85 120 130H0ZM1168 130C1300 85 1400 5 1536 0V130Z"/>
      <path fill="#180412" opacity=".5" d="M1220 130Q1430 42 1536 30V130Z"/>
      <path fill="none" stroke="#d44240" strokeWidth="2" d="M1220 130Q1390 55 1536 53"/>
    </svg>}
  </>
}
