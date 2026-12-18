// Real editor, public renderer and MongoDB. Only the media storage provider is local.
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const mongoose = require("mongoose");
const { chromium } = require("playwright");
process.env.SERVE_FRONTEND = "true";
process.env.JWT_SECRET = randomUUID();
const { app, server } = require("../server");
const User = require("../models/User");
let browser, db;
async function run() {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri());
  const password = randomUUID();
  await User.create({ name: "Publisher", email: "publisher@example.test", password, role: "website_admin",
    websitePermissions: ["content","media","publish","enquiries"], status: "active" });
  const assets = new Map();
  app.locals.previewAsset = async file => {
    const kind = file.mimetype.startsWith("video") ? "video" : "image";
    const id = randomUUID();
    const url = "/preview-assets/" + id;
    assets.set(url,file);
    return { kind, public_id:id, secure_url:url };
  };
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const base = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({ channel:"chromium" });
  const context = await browser.newContext();
  context.setDefaultTimeout(6000);
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    const file = assets.get(url.pathname);
    if (file) return route.fulfill({contentType:file.mimetype,body:file.buffer});
    return url.origin === base ? route.continue() : route.abort();
  });
  const page = await context.newPage(), live = await context.newPage();
  const errors = [];
  for (const tab of [page,live]) {
    tab.on("pageerror", e => errors.push(e.message));
    tab.on("console", msg => { if (msg.type() === "error") errors.push(msg.text()); });
  }
  await page.goto(base+"/login?portal=website");
  await page.fill("[name=email]","publisher@example.test");
  await page.fill("[name=password]",password);
  await page.click("button[type=submit]");
  const builder = page.locator(".builder");
  const editor = builder.locator("article").last();
  const global = page.locator(".centre > details").first();
  const field = (root,key) => root.getByLabel(key,{exact:true});
  const button = name => page.getByRole("button",{name,exact:true}).first();
  const pick = kind => builder.locator("article").first().getByRole("button",{name:new RegExp("· "+kind+"$")}).first().click();
  const save = async published => {
    const response = page.waitForResponse(r => r.url().endsWith("/site/versions") && r.request().method() === "POST");
    await button(published ? "Publish" : "Save draft").click();
    const res = await response;
    assert(res.ok(), await res.text());
    const version = await mongoose.model("SiteVersion").findById((await res.json())._id);
    assert.equal(version.published,published);
    await page.locator('strong[role=status]').filter({hasText: published ? /^Published$/ : /^Saved$/}).waitFor();
    return version.content;
  };
  await builder.waitFor();
  await live.goto(base+"/");
  const defaults = ["Hero","About","Experience","Services","Workshop","Coverage","Why us","Quotation","Contact","Footer"];
  const extras = ["Custom","Portfolio","Clients","Machinery","Testimonials","Product"];
  assert.equal(await builder.locator("button[draggable]").count(),defaults.length);
  for(const kind of [...defaults,...extras]) {
    if (defaults.includes(kind)) await pick(kind);
    else {
      await button("+ Add section").click();
      await field(editor,"Section type").selectOption(kind);
    }
    const heading = kind === "Experience" ? "48+" : kind+" revised";
    const text = "Description for "+kind;
    await field(editor,"heading").fill(heading);
    await field(editor,"text").fill(text);
    await field(editor,"button").fill("Details "+kind);
    await field(editor,"href").fill("/about");
    if (["Product","Portfolio"].includes(kind)) await field(editor,"category").fill("Outdoor");
    if (kind === "Quotation") {
      await editor.getByText("Quotation form labels").click();
      await field(editor,"label_customer").fill("Your full name");
      await field(editor,"submitLabel").fill("Ask for pricing");
    }
    const draft = await save(false);
    assert(draft.sections.some(s => s.kind === kind && s.heading === heading && s.text === text));
    const before = await (await fetch(base+"/api/site")).json();
    assert(!before?.sections.some(s=>s.heading === heading));
    await page.reload();
    await pick(kind);
    assert.equal(await field(editor,"heading").inputValue(),heading);
    await save(true);
    await live.reload();
    const block = live.locator('[id="'+kind+'"]');
    await block.waitFor();
    assert((await block.textContent()).includes(heading),kind);
    assert((await block.textContent()).includes(text),kind);
    assert.equal(await block.getByText("Details "+kind,{exact:true}).getAttribute("href"),"/about");
    if (kind === "Quotation") {
      await block.getByLabel("Your full name").waitFor();
      await block.getByText("Ask for pricing").waitFor();
    }
    if (kind === "Services") assert.equal(await block.locator(".tiles a").first().getAttribute("href"),"/request-quote?service=Description%20for%20Services");
    console.log(kind,"draft, editor refresh, publish, storefront refresh, heading, text and link OK");
  }
  await pick("About");
  await button("Duplicate").click();
  await field(editor,"heading").fill("Temporary");
  await button("Move section up").click();
  await button("Disable").click();
  const hidden = await save(true);
  assert.equal(hidden.sections.at(-2).heading,"Temporary");
  await live.reload();
  await live.locator(".Hero").waitFor();
  assert(!(await live.locator("main").textContent()).includes("Temporary"));
  await button("Enable").click();
  await button("Move section down").click();
  await button("Delete").click();
  await pick("About");
  await editor.getByText("Layout, page and colours").click();
  for(const [key,value] of Object.entries({background:"#eddecb",foreground:"#301020",font:"Georgia",padding:"52",anchor:"company",align:"center"}))
    await field(editor,key).fill(value);
  await global.locator("summary").click();
  for(const [key,value] of Object.entries({navigation:"Company /about",social:"https://example.com/social",maps:"https://example.com/maps",whatsapp:"919999999999",logoHeight:"85",speed:"430",name:"New brand",title:"Acceptance SEO title",description:"Acceptance SEO description"}))
    await field(global,key).fill(value);
  await field(global,"Animation").selectOption("none");
  await save(true);
  await live.reload();
  await live.locator("#company").waitFor();
  const style = await live.locator("#company").evaluate(el => {
    const s = getComputedStyle(el);
    return [s.backgroundColor,s.color,s.fontFamily,s.paddingTop,s.textAlign];
  });
  assert.deepEqual(style,["rgb(237, 222, 203)","rgb(48, 16, 32)","Georgia","52px","center"]);
  assert.equal(await live.locator("nav .brand").textContent(),"New brand");
  assert.equal(await live.title(),"Acceptance SEO title");
  assert.equal(await live.locator('meta[name="description"]').getAttribute("content"),"Acceptance SEO description");
  assert.equal(await live.locator('meta[property="og:title"]').getAttribute("content"),"Acceptance SEO title");
  assert.equal(await live.locator('meta[property="og:description"]').getAttribute("content"),"Acceptance SEO description");
  await live.locator(".store.none nav a[href='/about']").waitFor();
  await live.locator("#Contact a[href='https://example.com/maps']").waitFor();
  await live.locator("#Footer a[href='https://example.com/social']").waitFor();
  await live.locator("a[href='https://wa.me/919999999999']").waitFor();
  console.log("Duplicate, move, hide, enable, delete, style, motion, navigation and contact links OK");
  const choose = async (target, index=0) => {
    await button("Media").click();
    await page.getByRole("button",{name:"Use for "+target,exact:true}).nth(index).click();
    await builder.waitFor();
  };
  await button("Media").click();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64");
  const upload = page.locator('input[type=file][multiple]').filter({visible:true});
  await upload.setInputFiles(["first","second"].map(name => ({name:name+".png",mimeType:"image/png",buffer:png})));
  await page.getByRole("button",{name:"Use for logo"}).nth(1).click();
  await save(true);
  await live.reload();
  const logo = live.locator(".brand img");
  await logo.waitFor();
  assert.equal(await logo.evaluate(el=>el.height),85);
  const first = await logo.getAttribute("src");
  await choose("logo");
  await pick("Hero");
  await choose("section");
  await field(editor,"alt").fill("Banner artwork");
  await pick("Clients");
  await choose("section");
  await field(editor,"logoHeight").fill("76");
  await pick("Portfolio");
  await choose("section",1);
  await save(true);
  await live.reload();
  await logo.waitFor();
  assert.notEqual(await logo.getAttribute("src"),first);
  assert.equal(await live.locator("#Clients img").evaluate(el=>el.height),76);
  await live.locator(".billboard img[alt='Banner artwork']").waitFor();
  await live.locator("#Portfolio .tiles button").click();
  await live.locator("#Portfolio [role=dialog] img").waitFor();
  await live.getByText("Close ×",{exact:true}).click();
  await pick("Hero");
  await button("Remove image").click();
  await global.locator("summary").click();
  await button("Clear logo").click();
  await button("Duplicate").click();
  await field(editor,"heading").fill("Second banner");
  await save(true);
  await live.reload();
  await live.locator(".Hero").waitFor();
  assert.equal(await logo.count(),0);
  assert.equal(await live.locator(".billboard img").count(),0);
  await live.locator(".Hero button").click();
  await live.getByText("Second banner").waitFor();
  console.log("Logo add, resize, replacement and removal, client logo, gallery and hero slides OK");
  const video = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    const stream = canvas.captureStream(10);
    const recorder = new MediaRecorder(stream, {mimeType:"video/mp4"});
    const data = new Promise(resolve=> recorder.ondataavailable=event=>resolve(event.data));
    recorder.start();
    canvas.getContext("2d").fillRect(0,0,100,100);
    await new Promise(resolve=>setTimeout(resolve,300));
    recorder.stop();
    return Array.from(new Uint8Array(await (await data).arrayBuffer()));
  });
  await pick("Hero");
  await button("Media").click();
  await page.locator(".centre > article > select").selectOption("Videos");
  await upload.setInputFiles({name:"banner.mp4",mimeType:"video/mp4",buffer:Buffer.from(video)});
  await button("Use for video").click();
  await save(true);
  await live.reload();
  await live.locator(".Hero video").waitFor();
  await live.waitForFunction(()=>document.querySelector(".Hero video")?.readyState >= 1);
  await button("Remove video").click();
  await save(true);
  await live.reload();
  await live.locator(".Hero").waitFor();
  assert.equal(await live.locator(".Hero video").count(),0);
  console.log("Hero video upload, playback metadata, removal and republish OK");
  assert.deepEqual(errors,[]);
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  await browser?.close();
  server.close();
  await mongoose.disconnect();
  await db?.stop();
});
