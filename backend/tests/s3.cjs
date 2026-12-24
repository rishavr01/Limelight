const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Readable, Writable } = require("node:stream");
const { S3Client } = require("@aws-sdk/client-s3");
const commands = [];
const signatures = [];
S3Client.prototype.send = async command => {
  commands.push(command);
  if (command.constructor.name === "GetObjectCommand") {
    return { Body:Readable.from([Buffer.from("abc")]), ContentLength:3,
      ContentRange:command.input.Range ? "bytes 0-2/16" : undefined };
  }
};
require("@aws-sdk/s3-request-presigner").getSignedUrl = async (_,command,options) => {
  signatures.push([command.input.Key,options.expiresIn]);
  return "https://signed.invalid/file";
};
process.env.MEDIA_STORAGE = "s3";
process.env.S3_BUCKET = "isolated-test";
process.env.AWS_REGION = "ap-southeast-2";
const storage = require("../utils/storage");
const agency = require("../utils/agency");
const png = {mimetype:"image/png",buffer:Buffer.from("89504e470d0a1a0a00","hex")};
const pdf = {mimetype:"application/pdf",buffer:Buffer.from("%PDF-1.7")};
const video = {mimetype:"video/mp4",buffer:Buffer.from("000000106674797069736f6d00000000","hex")};

test("media is stored privately and never exposed via a public /api/media URL", async t => {
  for (const [file,folder] of [[png,"Logos"],[pdf,"Documents"],[video,"Videos"]]) {
    const result = await agency.publicAsset(file,folder);
    // ERP media must not be reachable through the removed public /api/media route.
    assert(!storage.websiteUrl(result.secure_url), "media is not a public website URL");
    assert.equal(result.secure_url, result.public_id, "media URL is the private object id");
    assert.equal(commands.at(-1).input.ContentType,file.mimetype);
    assert.equal("s3:"+commands.at(-1).input.Key,result.public_id);
    await assert.rejects(agency.publicAsset({...file,buffer:Buffer.alloc(30)},folder),{status:400});
  }
  t.mock.method(S3Client.prototype,"send",async()=>{ throw Error("S3 failed"); });
  await assert.rejects(agency.publicAsset(png,"Homepage"),/S3 failed/);
});

test("private identifiers, prefix restrictions and legacy reads across provider switches", async t => {
  const enquiry = await agency.privatePdf(pdf);
  const recce = await agency.photo(png,"recce",true);
  const work = await storage.put(png,"work-orders","png");
  delete process.env.MEDIA_STORAGE;
  t.after(()=>{process.env.MEDIA_STORAGE="s3";});
  assert.equal(storage.enabled(),false);
  await agency.privateUrl(enquiry.public_id,"pdf","enquiries");
  await agency.privateUrl(recce.public_id,"image","recce");
  await storage.sign(work.public_id,"work-orders");
  assert.deepEqual(signatures,[enquiry,recce,work].map(x=>[x.public_id.slice(3),900]));
  await assert.rejects(storage.sign(recce.public_id,"enquiries"));
  await assert.rejects(storage.sign("s3:limelight/recce/../secret","recce"));
  await assert.rejects(storage.remove(recce.public_id,"recce"));
  await storage.remove(work.public_id,"work-orders");
  assert.equal(commands.at(-1).constructor.name,"DeleteObjectCommand");
  const mock = t.mock.method(require("cloudinary").v2,"url",()=> "legacy");
  assert.equal(await agency.privateUrl("old","pdf","enquiries"),"legacy");
  assert.equal(mock.mock.calls[0].arguments[1].type,"authenticated");
});

async function request(name,range) {
  const headers = {};
  let body = "";
  const res = new Writable({write(chunk,enc,done){body+=chunk;done();}});
  Object.assign(res,{
    statusCode:200,
    status(code){this.statusCode=code;return this;},
    sendStatus(code){this.status(code);this.end();},
    set(key,value){Object.assign(headers,typeof key==="string"?{[key]:value}:key);return this;},
  });
  await storage.serve({params:{name},path:"/api/media/"+name,headers:{range}},res,assert.fail);
  return {code:res.statusCode,headers,body};
}
test("private media stream util only accepts generated names and single ranges",async()=>{
  // The util is no longer mounted at a public route; this validates its path
  // containment/range logic directly so a future mis-mount cannot escape.
  const stored = await storage.put(video,"website","mp4");
  const name=stored.public_id.slice("s3:limelight/website/".length);
  const result=await request(name,"bytes=0-2");
  assert.equal(result.code,206);
  assert.equal(result.headers["Content-Range"],"bytes 0-2/16");
  assert.equal(result.headers["Content-Type"],"video/mp4");
  assert.equal(result.body,"abc");
  assert.equal(commands.at(-1).input.Range,"bytes=0-2");
  assert.equal(commands.at(-1).input.Key,"limelight/website/"+name);
  assert.equal((await request(name)).code,200);
  const before=commands.length;
  for(const bad of ["../recce/"+name,"enquiries%2F"+name,"x.svg",name+"/"]) assert.equal((await request(bad)).code,404);
  assert.equal((await request(name,"bytes=0-1,3-4")).code,416);
  assert.equal(commands.length,before);
});
