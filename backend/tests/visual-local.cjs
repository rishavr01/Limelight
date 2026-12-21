// Run against tests/preview.cjs on a fresh isolated database.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const base = "http://127.0.0.1:"+(Number(process.env.PREVIEW_PORT)||4173);
const dir = process.env.REVIEW_DIR || "/private/tmp/ll-v5/review";
fs.mkdirSync(dir,{recursive:true});
const snap=(page,name)=>page.screenshot({path:path.join(dir,name+".png")});
async function run(browser){
  const errors=[];
  const ctx=await browser.newContext({viewport:{width:1536,height:1024},recordVideo:{dir,size:{width:1152,height:768}}});
  const page=await ctx.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+r.url())});
  const visit=async url=>{
    await page.goto(base+url);
    await page.locator(url==="/login"?"form":"main.store").waitFor();
    await page.waitForTimeout(850);
  };
  await visit("/");
  await snap(page,"home");
  await page.locator('.city[data-environment]').waitFor();
  assert.equal(await page.locator(".sky-switch").count(),0,"time-of-day controls must not be exposed");
  await page.locator(".mega-trigger").click();
  await page.locator(".mega a").first().waitFor();
  await snap(page,"menu");
  await page.keyboard.press("Escape");
  await page.locator(".art").waitFor();
  await snap(page,"billboard");
  await page.locator(".card-controls button").last().click();
  assert.match(await page.locator(".photos a").first().innerText(),/Signage/);
  await page.locator(".Simulator").scrollIntoViewIfNeeded();
  await page.getByLabel("Sign type").selectOption("4");
  const fascia=page.locator('.mock[data-space="0"] .sample');
  await page.getByLabel("Panel",{exact:true}).fill("#E5DAC9");
  assert.equal(await fascia.evaluate(el=>getComputedStyle(el).getPropertyValue("--panel-color").trim().toLowerCase()),"#e5dac9");
  await page.getByLabel("Letters",{exact:true}).fill("#59758F");
  assert.equal(await page.locator(".mock .sample").first().evaluate(el=>getComputedStyle(el).getPropertyValue("--letter-color").trim().toLowerCase()),"#59758f");
  await page.getByLabel("Panel material").selectOption("polished-metal");
  await page.getByLabel("Letter material").selectOption("illuminated");
  assert.equal(await page.locator(".mock").first().getAttribute("data-panel-material"),"polished-metal");
  assert.equal(await page.locator(".mock").first().getAttribute("data-letter-material"),"illuminated");
  await page.getByText("Night view",{exact:true}).click();
  await page.waitForTimeout(900);
  await snap(page,"simulator");
  await page.getByText("Compare 2D and 3D",{exact:true}).click();
  assert.equal(await page.locator(".side-by-side .mock").count(),2);
  await snap(page,"comparison");
  await page.getByText("Single view",{exact:true}).click();
  for(const i of [1,2,3,4,5]){
    await page.locator(".lab select").first().selectOption(String(i));
    await page.locator(".mock img").evaluate(img=>img.decode());
    await snap(page,"placement-"+i);
  }
  await page.getByText("Reset preview").click();
  assert.equal(await page.getByLabel("Sign type").inputValue(),"0");
  assert.equal(await page.getByLabel("Panel",{exact:true}).inputValue(),"#c4c9cf");
  assert.equal(await page.getByLabel("Letters",{exact:true}).inputValue(),"#59758f");
  await page.getByRole("button",{name:"Flex",exact:true}).click();
  await page.locator(".material-picker h3").getByText("Flex").waitFor();
  await page.locator(".Footer").scrollIntoViewIfNeeded();
  await page.waitForTimeout(900);
  await snap(page,"footer");
  const routes=["services","services/outdoor-advertising","services/signage-solutions","services/printing-display","services/brand-identity","portfolio","about","workshop","experience","materials","faq","contact","request-quote","videos","downloads","privacy","terms","missing","login"];
  for(const route of routes){
    await visit("/"+route);
    await snap(page,route.replace("/","-"));
    if(route==="missing")await page.getByText("404 · Page not found").waitFor();
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))errors.push(route);
  }
  // Local-only illustrative fixtures for content that has not been supplied.
  const fixture=await import("../../frontend/src/storeContent.js");
  const data={...fixture.initial,sections:[...fixture.initial.sections,
    {kind:"Portfolio",heading:"Illustrative storefront",text:"Local demonstration only",image:"/campaign/cards/shop.jpg",beforeImage:"/campaign/cards/office.jpg",category:"Signage",page:"/portfolio"},
    {kind:"Video",heading:"Illustrative video",text:"Local playback sample",video:"/fixture.mp4",image:"/campaign/cards/printing.jpg",page:"/videos"},
    {kind:"Video",heading:"Storefront sample",text:"Test fixture",video:"/fixture.mp4",image:"/campaign/cards/shop.jpg",page:"/videos"}]};
  const clip=await page.evaluate(async()=>{
    const canvas=document.createElement("canvas");
    canvas.width=640;canvas.height=360;
    const graphics=canvas.getContext("2d");
    const recorder=new MediaRecorder(canvas.captureStream(10),{mimeType:"video/mp4"});
    const done=new Promise(resolve=>recorder.ondataavailable=e=>resolve(e.data));
    recorder.start();
    graphics.fillStyle="#430d17";graphics.fillRect(0,0,640,360);
    graphics.fillStyle="#fff";graphics.font="30px Georgia";
    graphics.fillText("Local playback test",160,180);
    await new Promise(r=>setTimeout(r,500));
    recorder.stop();
    return Array.from(new Uint8Array(await (await done).arrayBuffer()));
  });
  await page.route("**/api/site",r=>r.fulfill({json:data}));
  await page.route("**/fixture.mp4",r=>r.fulfill({contentType:"video/mp4",body:Buffer.from(clip)}));
  await visit("/portfolio/illustrative-storefront");
  await page.locator(".compare input").press("ArrowRight");
  assert.equal(await page.locator(".compare input").inputValue(),"51");
  await snap(page,"sample-project");
  await visit("/videos");
  await snap(page,"sample-videos");
  await page.locator(".film-cover").first().click();
  await page.waitForFunction(()=>document.querySelector("dialog video")?.readyState>=1,null,{timeout:5000});
  await snap(page,"sample-playback");
  await page.keyboard.press("Escape");
  await page.locator("dialog video").waitFor({state:"detached"});
  await ctx.close();
  await page.video().saveAs(path.join(dir,"walkthrough.webm"));
  const mobile=await browser.newPage({reducedMotion:"reduce"});
  await mobile.goto(base);
  await mobile.locator(".city[data-quality=static]").waitFor({timeout:6000});
  for(const width of [320,360,375,390,414,480,768,820,1024,1280,1440,1920,2560]){
    await mobile.setViewportSize({width,height:900});
    await mobile.waitForTimeout(100);
    const overflow=await mobile.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    if(overflow>1)errors.push({width,overflow});
    if([320,390,768,1024,1280,2560].includes(width))await snap(mobile,"home-"+width);
  }
  const file=process.env.PREVIEW_ACCOUNTS;
  if(file){
    const user=JSON.parse(fs.readFileSync(file,"utf8")).website_admin;
    assert.equal(user.email,"website_admin@preview.invalid");
    await mobile.setViewportSize({width:1536,height:1024});
    await mobile.goto(base+"/login?portal=website");
    await mobile.fill("[name=email]",user.email);
    await mobile.fill("[name=password]",user.password);
    await mobile.click("button[type=submit]");
    await mobile.locator(".builder").waitFor({timeout:8000});
    await snap(mobile,"builder");
    for(const label of ["Billboard artwork & lighting","Section animation"]){
      await mobile.getByText(label,{exact:true}).first().click();
      await mobile.getByText(label,{exact:true}).first().evaluate(e=>e.scrollIntoView({block:"start"}));
      await mobile.waitForTimeout(500);await snap(mobile,"editor-"+label.split(" ")[0]);
    }
  }
  console.log({routes:routes.length+1,widths:13,errors});
  assert.deepEqual(errors,[]);
}
chromium.launch({channel:"chromium"}).then(async browser=>{
  try{await run(browser)}finally{await browser.close()}
}).catch(e=>{console.error(e);process.exitCode=1});
