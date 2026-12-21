import {useEffect,useRef} from "react";

export function ProductCanvas({src,finish,quality,night,environment,onReady}){
  const ref=useRef(null);
  const rendererRef=useRef(null);
  const environmentRef=useRef(environment||(night?"night":"day"));
  useEffect(()=>{
    const canvas=ref.current,win=canvas.ownerDocument.defaultView;
    const query=win.matchMedia("(min-width: 761px) and (prefers-reduced-motion: no-preference)");
    const city=canvas.closest(".city");
    let visible=false,controller,dispose;
    function stop(){
      controller?.abort();dispose?.();dispose=null;
      onReady(false);
    }
    async function sync(){
      stop();
      if(!visible||!query.matches||["low","static"].includes(city?.dataset.quality||quality)||(!city && win.navigator.hardwareConcurrency<4)||win.navigator.connection?.saveData)return;
      controller=new AbortController();
      const {signal}=controller;
      try{
        const bytes=src?await fetch(src,{signal,credentials:"omit"}).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()}):null;
        const {renderProduct}=await import("./renderProduct");
        if(signal.aborted)return;
        dispose=renderProduct(canvas,bytes&&new Uint8Array(bytes),finish,quality,environmentRef.current);
        rendererRef.current=dispose;
        onReady(true);
      }catch{if(!signal.aborted)stop()}
    }
    function lost(e){e.preventDefault();stop()}
    const observer=new win.IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    observer.observe(canvas);
    const mode=new win.MutationObserver(([record])=>{
      if(record.oldValue!==city.dataset.quality)sync();
    });
    if(city)mode.observe(city,{attributes:true,attributeFilter:["data-quality"],attributeOldValue:true});
    query.addEventListener("change",sync);
    canvas.addEventListener("webglcontextlost",lost);
    canvas.addEventListener("webglcontextrestored",sync);
    return ()=>{observer.disconnect();mode.disconnect();query.removeEventListener("change",sync);
      canvas.removeEventListener("webglcontextlost",lost);canvas.removeEventListener("webglcontextrestored",sync);stop();rendererRef.current=null};
  },[src,finish,quality,onReady]);
  useEffect(()=>{environmentRef.current=environment||(night?"night":"day");rendererRef.current?.setEnvironment?.(environmentRef.current)},[environment,night]);
  return <canvas className="model-preview" aria-hidden="true" ref={ref}/>;
}
