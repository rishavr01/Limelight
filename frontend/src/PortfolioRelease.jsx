import {useRef, useState} from "react";
import {erpApi, websiteApi} from "./services/api";

export function ApproveCopy({id}){
  const dialog=useRef();
  const [message,set]=useState("");
  const [busy,wait]=useState(false);
  async function approve(event){
    event.preventDefault();
    const form=event.currentTarget;
    const {heading,text}=Object.fromEntries(new FormData(form));
    wait(true);
    try{
      await erpApi.post("/site/releases/"+id,{heading,text,approved:true});
      form.reset();
      set("Approved copy is available to website editors.");
    }catch(e){set(e.response?.data?.message||"Could not approve copy. Try again.")}
    finally{wait(false)}
  }
  return <>
    <button className="module-row-action" onClick={()=>dialog.current.showModal()}>Portfolio approval</button>
    <dialog ref={dialog} aria-label="Approve portfolio copy" style={{margin:"auto",width:"min(92vw,480px)",padding:24,borderRadius:14,border:0,whiteSpace:"normal"}}>
      <form onSubmit={approve} style={{display:"grid",gap:16}}>
        <h3>Approve public copy</h3>
        <p>Enter only text cleared for publication. This replaces the suggestion for this project. Editors must separately publish any changes.</p>
        <input aria-label="Public title" placeholder="Public title" name="heading" maxLength={160} required/>
        <textarea aria-label="Public description" placeholder="Public description" rows={6} maxLength={2000} name="text" required/>
        <label><input type="checkbox" required/> I have approval to share this text.</label>
        <button disabled={busy}>Approve for website review</button>
        <output>{message}</output>
        <button type="button" onClick={()=>dialog.current.close()}>Close</button>
      </form>
    </dialog>
  </>;
}

export function ApprovedCopy({append}){
  const [rows,set]=useState([]);
  const [message,say]=useState("");
  async function load(){
    try{
      const {data}=await websiteApi.get("/site/releases");
      set(data);say(data.length?"":"No approved project descriptions yet.");
    }catch{say("Could not load approved copy. Try again.")}
  }
  return <details>
    <summary>Approved project copy</summary>
    <button onClick={load}>Load approved projects</button>
    <p role="status">{message}</p>
    {rows.map(({heading,text},i)=><div key={i}><b>{heading}</b><p>{text}</p>
      <button onClick={()=>append({kind:"Portfolio",heading,text,disabled:true})}>Insert hidden case study</button>
    </div>)}
  </details>;
}
