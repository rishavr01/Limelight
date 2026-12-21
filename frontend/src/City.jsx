import {ProductCanvas} from "./ProductCanvas";
import { useState,useRef,useEffect } from "react";
import { BadgeCheck, Zap, MapPin, Users } from "lucide-react";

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
  const [environment,setEnvironment]=useState(s.environment||"sunrise");
  const [ready,loaded]=useState(false);
  const slides=[s.image || s.boardText || site.logo || site.name, s.beforeImage || options[0], s.extraImage || options[1]].filter(Boolean);
  const current=slides[index] || slides[0];
  const photo=[s.image,site.logo,s.beforeImage,s.extraImage].includes(current);
  const sky=environment;
  useEffect(()=>{
    const el=root.current,doc=el.ownerDocument,win=doc.defaultView;
    const reduce=win.matchMedia("(prefers-reduced-motion: reduce)"),phases=["sunrise","day","sunset","night"];
    let visible=false,frame=0,lastPhase=-1,elapsed=0,lastNow=0,creativeAt=0;
    const total=Math.max(40,Math.min(600,Number(s.environmentDuration)||180))*1000;
    const speed=Math.max(.25,Math.min(3,Number(s.environmentSpeed)||1));
    const phaseMs=total/(4*speed);
    function tick(now){
      if(!visible||doc.hidden||reduce.matches)return;
      if(lastNow)elapsed+=Math.min(100,now-lastNow);lastNow=now;
      const phase=Math.floor((elapsed%(phaseMs*4))/phaseMs);
      if(phase!==lastPhase){lastPhase=phase;setEnvironment(phases[phase]);}
      if(slides.length>1&&elapsed-creativeAt>Math.max(8000,Number(s.creativeDuration)||14000)){creativeAt=elapsed;set(i=>(i+1)%slides.length)}
      frame=win.requestAnimationFrame(tick);
    }
    function sync(){win.cancelAnimationFrame(frame);lastNow=0;if(reduce.matches){setEnvironment("day");return}if(visible&&!doc.hidden)frame=win.requestAnimationFrame(tick)}
    const observer=new win.IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()},{threshold:.08});
    observer.observe(el);doc.addEventListener("visibilitychange",sync);reduce.addEventListener("change",sync);sync();
    return()=>{observer.disconnect();win.cancelAnimationFrame(frame);doc.removeEventListener("visibilitychange",sync);reduce.removeEventListener("change",sync)};
  },[s.environmentDuration,s.environmentSpeed,s.creativeDuration,slides.length]);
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
  return <>
    <div ref={root} className="stage city" data-environment={sky} data-environment-duration={s.environmentDuration||180} data-environment-speed={s.environmentSpeed||1} data-shadow={s.boardShadow} data-camera={s.cameraSpeed} data-traffic={s.trafficSpeed} data-mobile={s.boardMobile} data-light={s.boardLight} data-motion={s.boardMotion}>
      <div className="camera" style={s.extraImage2 ? {backgroundImage:'url("'+s.extraImage2+'")'} : undefined}>
        <div className="haze" aria-hidden="true"/>
        <div className="art" data-rendered={ready && index===0} key={current} style={{translate:(Number(s.position)||0)+"%",scale:Number(s.scale)||1,rotate:(Number(s.rotation)||0)+"deg"}}>
          {s.model && index===0 && site.animationsEnabled!==false && !s.desktopStill && s.boardMotion!=="off" && <ProductCanvas src={s.model} environment={sky} quality={s.quality} onReady={loaded}/>}
          {photo ? <picture>{!index && s.mobileImage && <source media="(max-width:760px)" srcSet={s.mobileImage}/>}<img src={current} alt={s.alt || site.name}/></picture> :
          <div className="board-brand"><strong>{index ? current : s.billboardLabel || current}</strong>{!index && <span>{site.tagline}</span>}</div>}
        </div>
      </div>
    </div>
    {s.curves!=="hidden" && <svg className="ribbons" viewBox="0 0 1536 130" preserveAspectRatio="none" aria-hidden="true">
      <path fill="var(--wine)" d="M0 8Q42 85 120 130H0ZM1168 130C1300 85 1400 5 1536 0V130Z"/>
      <path fill="#180412" opacity=".5" d="M1220 130Q1430 42 1536 30V130Z"/>
      <path fill="none" stroke="#d44240" strokeWidth="2" d="M1220 130Q1390 55 1536 53"/>
    </svg>}
  </>
}
