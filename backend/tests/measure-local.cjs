// Compare two local distributions using the empty-site response. No database.
const {chromium}=require("playwright");
const fs=require("node:fs");
const path=require("node:path");
const express=require("express");
const gzip=require("../utils/compressedAssets");
const dir=path.resolve(process.argv[2]||"/private/tmp/ll-v5");
async function measure(browser,label,dist){
  const app=express();
  app.get("/api/site",(_,res)=>res.json(null));
  app.use(gzip(dist),express.static(dist));
  app.get("*",(_,res)=>res.sendFile(path.join(dist,"index.html")));
  const server=app.listen(0,"127.0.0.1");
  await new Promise(done=>server.once("listening",done));
  try{
    for(const route of ["/","/services","/contact"]){
      for(const slow of [false,true]){
        const page=await browser.newPage({viewport:{width:slow?390:1536,height:slow?850:1024},isMobile:slow});
        const cdp=await page.context().newCDPSession(page);
        if(slow){
          await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
          await cdp.send("Network.enable");
          await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:80,downloadThroughput:600000,uploadThroughput:150000});
        }
        await page.addInitScript(()=>{
          window.sample={lcp:0,cls:0,blocking:0};
          for(const type of ["largest-contentful-paint","layout-shift","longtask"]){
            new PerformanceObserver(list=>{
              for(const entry of list.getEntries()){
                if(type==="largest-contentful-paint")sample.lcp=Math.round(entry.startTime);
                if(type==="layout-shift"&&!entry.hadRecentInput)sample.cls+=entry.value;
                if(type==="longtask")sample.blocking+=Math.max(0,entry.duration-50);
              }
            }).observe({type,buffered:true});
          }
        });
        await page.goto("http://127.0.0.1:"+server.address().port+route,{waitUntil:"networkidle"});
        await page.waitForTimeout(1200);
        const data=await page.evaluate(async()=>{
          const list=performance.getEntriesByType("navigation").concat(performance.getEntriesByType("resource"));
          const start=performance.now();
          for(let i=0;i<30;i++)await new Promise(requestAnimationFrame);
          return {...sample,requests:list.length,bytes:list.reduce((n,e)=>n+e.transferSize,0),js:list.filter(e=>e.name.endsWith(".js")).reduce((n,e)=>n+e.encodedBodySize,0),frameMs:Math.round((performance.now()-start)/30),heap:performance.memory?.usedJSHeapSize};
        });
        console.log(label,route,slow?"mobile":"desktop",JSON.stringify(data));
        await page.screenshot({path:path.join(dir,label+"-"+(route.slice(1)||"home")+(slow?"-mobile":"")+".png")});
        await page.close();
      }
    }
  }finally{server.close()}
}
(async()=>{
  const browser=await chromium.launch({channel:"chromium",args:["--disable-webgl"]});
  try{
    for(const [label,dist] of [["before",path.join(dir,"base")],["after",path.resolve(__dirname,"../../frontend/dist")]]){
      if(fs.existsSync(dist))await measure(browser,label,dist);
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
