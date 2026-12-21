import { useEffect, useRef, useState } from "react";
import "./introduction.css";

const motionOff = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function ModelStage({ src }) {
  const host=useRef(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let cancelled=false,renderer,frame,observer,model;
    const target=host.current;
    if(!target||!src)return;
    (async()=>{
      const [THREE,{GLTFLoader}]=await Promise.all([import("three"),import("three/addons/loaders/GLTFLoader.js")]);
      if(cancelled)return;
      const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(32,1,.1,100);
      renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      target.replaceChildren(renderer.domElement);
      scene.add(new THREE.HemisphereLight(0xffffff,0x9ba8b5,2.2));
      const key=new THREE.DirectionalLight(0xfff1d8,3.2);key.position.set(-3,5,6);scene.add(key);
      const fill=new THREE.DirectionalLight(0xffffff,1.3);fill.position.set(4,1,-3);scene.add(fill);
      camera.position.set(0,.1,5.2);
      const render=()=>{if(cancelled)return;if(model&&!motionOff())model.rotation.y+=.0018;renderer.render(scene,camera);if(!motionOff())frame=requestAnimationFrame(render)};
      const resize=()=>{const w=Math.max(1,target.clientWidth),h=Math.max(1,target.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera)};
      observer=new ResizeObserver(resize);observer.observe(target);resize();
      new GLTFLoader().load(src,gltf=>{
        if(cancelled)return;
        model=gltf.scene;
        const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
        const largest=Math.max(size.x,size.y,size.z)||1;
        model.scale.setScalar(2.35/largest);model.position.sub(center.multiplyScalar(2.35/largest));
        scene.add(model);render();
      },undefined,()=>{if(!cancelled)setFailed(true)});
    })().catch(()=>{if(!cancelled)setFailed(true)});
    return()=>{cancelled=true;cancelAnimationFrame(frame);observer?.disconnect();renderer?.dispose();target.replaceChildren()};
  },[src]);
  return <div className="intro-model-stage" ref={host}>{failed&&<span role="status">3D model preview unavailable</span>}</div>;
}

/** A dismissible, one-per-tab homepage introduction. It never delays site rendering. */
export function Introduction({ site, preview = false }) {
  const [open, setOpen] = useState(false);
  const [finished, setFinished] = useState(false);
  const enabled = site.introEnabled === true;
  const duration = Math.max(1200, Math.min(8000, Number(site.introDuration) || 3200));

  useEffect(() => {
    if (!enabled || preview || location.pathname !== "/") return;
    const reduced = motionOff();
    let seen = false;
    try { seen = sessionStorage.getItem("limelight:intro:seen") === "1"; } catch { /* Session storage is optional. */ }
    if (seen || reduced) return;
    const startTimer = window.setTimeout(() => setOpen(true), 0);
    const timer = window.setTimeout(() => {
      setOpen(false);
      setFinished(true);
      try { sessionStorage.setItem("limelight:intro:seen", "1"); } catch { /* Intro remains dismissible without storage. */ }
    }, duration);
    return () => { window.clearTimeout(startTimer); window.clearTimeout(timer); };
  }, [enabled, preview, duration]);

  const dismiss = () => {
    setOpen(false);
    setFinished(true);
    try { sessionStorage.setItem("limelight:intro:seen", "1"); } catch { /* Optional. */ }
  };
  if (!enabled || (!preview && !open) || finished) return null;
  const mode = site.introMode || "cinematic";
  const background = site.introBackgroundImage || site.introPhoto || site.introVideoPoster;
  const style = {
    "--intro-duration": `${duration}ms`,
    "--intro-bg": site.introBackground || "#FAFAF8",
    "--intro-zoom": Number(site.introZoom || 104) / 100,
    "--intro-overlay": Math.max(0, Math.min(80, Number(site.introOverlay) || 0)) / 100,
    "--intro-x": site.introPositionX || "center",
    "--intro-y": site.introPositionY || "center",
  };
  return <div className={`cinematic-intro ${preview ? "is-preview" : ""} mode-${mode}`} style={style} role={preview ? undefined : "dialog"} aria-label="LIMELIGHT introduction">
    {mode === "video" && site.introVideo ? <video className="cinematic-intro-media" src={site.introVideo} poster={site.introVideoPoster || undefined} autoPlay muted playsInline loop={preview} onEnded={preview?undefined:dismiss} onError={preview?undefined:dismiss} /> : (mode === "photo" ? site.introPhoto || background : background) && <picture className="cinematic-intro-picture">{site.introMobileImage&&<source media="(max-width: 600px)" srcSet={site.introMobileImage}/>}<img className="cinematic-intro-media" src={mode === "photo" ? site.introPhoto || background : background} alt="" /></picture>}
    <div className="cinematic-intro-shade" />
    <div className="intro-architecture" aria-hidden="true"><span/><span/><span/><i>{site.introModel?<ModelStage src={site.introModel}/>:site.introBillboardImage&&<img className="intro-billboard-art" src={site.introBillboardImage} alt=""/>}</i></div>
    <div className="intro-brand">
      {site.introLogo || site.logo ? <img src={site.introLogo || site.logo} alt={site.name || "LIMELIGHT"} style={{width:`${Math.max(80,Math.min(520,Number(site.introLogoWidth)||260))}px`}}/> : <strong>{site.name || "LIMELIGHT"}</strong>}
      {site.introText && <p>{site.introText}</p>}
    </div>
    {!preview && <button type="button" className="intro-skip" onClick={dismiss}>Skip introduction <span aria-hidden="true">↗</span></button>}
  </div>;
}
