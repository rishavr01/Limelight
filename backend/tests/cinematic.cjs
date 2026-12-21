// Run against the isolated preview. All site and model responses stay in this browser.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const {metadata,visibleSite}=require("../utils/publicSite");
function triangle(changes={}){
  const doc={asset:{version:"2.0"},buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteLength:36}],
    accessors:[{bufferView:0,count:3,type:"VEC3",componentType:5126}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}],...changes};
  const json=JSON.stringify(doc),size=Math.ceil(json.length/4)*4;
  const bytes=Buffer.alloc(28+size+36,32);
  [0x46546c67,2,bytes.length,size,0x4e4f534a].forEach((v,i)=>bytes.writeUInt32LE(v,i*4));
  bytes.write(json,20);
  bytes.writeUInt32LE(36,20+size);
  bytes.writeUInt32LE(0x004e4942,24+size);
  Buffer.from(new Float32Array([-1,-1,0,1,-1,0,0,1,0]).buffer).copy(bytes,28+size);
  return bytes;
}
async function run(){
  const {readModel}=await import("../utils/geometry.mjs");
  assert.equal(readModel(triangle()).positions.length,9);
  assert.throws(()=>readModel(triangle({buffers:[{uri:"outside.bin"}]})));
  assert.throws(()=>readModel(triangle({bufferViews:[{buffer:0,byteLength:8}]})));
  const site=visibleSite({content:{name:"<script>",pagePortfolioPublished:false,sections:[{kind:"Portfolio"},{disabled:true}]}});
  assert.deepEqual(site.sections,[]);
  assert.deepEqual(visibleSite({withdrawn:true,content:site}),{withdrawn:true,sections:[]});
  assert.match(metadata("<title></title></head>","/",site).html,/&lt;script&gt;/);
  assert.equal(metadata("","/portfolio/secret",site).status,404);
  console.log("Geometry validation and publication metadata passed");
  const {initial}=await import("../../frontend/src/storeContent.js");
  const browser=await chromium.launch({channel:"chromium",args:["--enable-unsafe-swiftshader"]});
  try{
    const page=await browser.newPage({viewport:{width:1536,height:1024}});
    const errors=[],requests=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",r=>requests.push(r.url()));
    const url="http://127.0.0.1:"+(Number(process.env.PREVIEW_PORT)||4174);
    await page.route("**/api/site",r=>r.fulfill({json:initial}));
    await page.route("**/demo.glb",r=>r.fulfill({body:triangle()}));
    await page.goto(url);
    await page.locator(".city .art").first().waitFor();
    assert(!requests.some(x=>x.includes("renderProduct")));
    initial.sections.find(s=>s.kind==="Hero").model="/demo.glb";
    await page.reload();
    const active=page.locator('.city .art[data-rendered=true]').first();
    await active.waitFor({timeout:15000});
    await active.locator("canvas").evaluate(c=>{
      window.extension=c.getContext("webgl2").getExtension("WEBGL_lose_context");
      window.extension.loseContext();
    });
    await active.waitFor({state:"hidden"});
    await page.waitForTimeout(500);
    await page.evaluate(()=>window.extension.restoreContext());
    await active.waitFor({timeout:15000});
    console.log("Lazy load, GLB, context loss and recovery passed");
    await page.goto(url+"/materials");
    await page.getByText("Inspect finish",{exact:true}).first().click();
    await page.locator('.swatch[data-ready=true]').first().waitFor();
    if(process.env.REVIEW_DIR)await page.screenshot({path:process.env.REVIEW_DIR+"/finish.png"});
    await page.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type==="webgl2"?null:original.call(this,type,...args)};
    });
    await page.goto(url);
    await page.locator(".city .art canvas").first().waitFor({state:"attached"});
    await page.waitForTimeout(1000);
    assert.equal(await active.count(),0);
    await page.route("**/api/site",r=>r.fulfill({status:503}),{times:1});
    await page.reload();
    await page.getByText("Try again",{exact:true}).click();
    await page.locator(".city").first().waitFor();
    console.log("Unavailable site and retry passed");
    assert.deepEqual(errors,[]);
    console.log("Material rendering and no-WebGL fallback passed");
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
