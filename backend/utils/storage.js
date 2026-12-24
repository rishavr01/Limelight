const { randomUUID } = require("node:crypto");
const { pipeline } = require("node:stream/promises");
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { check } = require("./relationships");

const types = {
  jpg: "image/jpeg", png: "image/png", webp: "image/webp",
  pdf: "application/pdf", mp4: "video/mp4", glb: "model/gltf-binary",
};
const base = "/api/media/";
const filename = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(jpg|png|webp|pdf|mp4|glb)$/;
let client;
const aws = () => client ||= new S3Client({ region: process.env.AWS_REGION || "ap-southeast-2" });
function bucket() {
  if (!process.env.S3_BUCKET) throw Object.assign(new Error("Missing bucket"), {status:503, code:"MEDIA_STORAGE_UNAVAILABLE"});
  return process.env.S3_BUCKET;
}
exports.enabled = () => process.env.MEDIA_STORAGE === "s3";
exports.isS3 = id => typeof id === "string" && id.startsWith("s3:");
exports.websiteUrl = url => typeof url === "string" && url.startsWith(base) && filename.test(url.slice(base.length));

exports.imageExtension = ({buffer:b, mimetype}) => {
  const ext = b.length > 3 && b.subarray(0,3).equals(Buffer.from("ffd8ff","hex")) ? "jpg"
    : b.length > 8 && b.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex")) ? "png"
    : b.toString("latin1",0,4)==="RIFF" && b.toString("latin1",8,12)==="WEBP" &&
      ["VP8 ","VP8L","VP8X"].includes(b.toString("latin1",12,16)) ? "webp" : null;
  check(ext && types[ext] === mimetype, "Invalid image signature");
  return ext;
};

function keyFor(id, area) {
  const prefix = "s3:limelight/" + area + "/";
  check(["website","enquiries","recce","work-orders"].includes(area) &&
    exports.isS3(id) && id.startsWith(prefix) && filename.test(id.slice(prefix.length)), "Invalid media key");
  return id.slice(3);
}
exports.put = async (file, area, ext) => {
  const name = randomUUID() + "." + ext;
  const id = "s3:limelight/" + area + "/" + name;
  const Key = keyFor(id, area);
  await aws().send(new PutObjectCommand({Bucket:bucket(), Key, Body:file.buffer, ContentType:types[ext]}));
  return {public_id:id, secure_url:area==="website" ? base+name : id, bytes:file.buffer.length};
};
exports.sign = async (id, area) => {
  check(area !== "website", "Invalid private area");
  const Key = keyFor(id, area);
  return getSignedUrl(aws(), new GetObjectCommand({Bucket:bucket(), Key}), {expiresIn: 15 * 60});
};
exports.remove = async (id, area) => {
  check(["website","work-orders"].includes(area), "Invalid deletion");
  const Key = keyFor(id, area);
  await aws().send(new DeleteObjectCommand({Bucket:bucket(), Key}));
};

exports.serve = async (req,res,next) => {
  const match = filename.exec(req.params.name);
  if (!match || req.path !== base + req.params.name) return res.sendStatus(404);
  const Range = req.headers.range;
  if (Range !== undefined && !/^bytes=(?:\d+-\d*|-\d+)$/.test(Range)) return res.sendStatus(416);
  try {
    const object = await aws().send(new GetObjectCommand({
      Bucket:bucket(), Key:"limelight/website/"+req.params.name, Range,
    }));
    res.set({"Content-Type":types[match[1]], "Accept-Ranges":"bytes", "X-Content-Type-Options":"nosniff"});
    if (object.ContentLength != null) res.set("Content-Length", String(object.ContentLength));
    if (object.ContentRange) res.status(206).set("Content-Range",object.ContentRange);
    if (req.method === "HEAD") {
      object.Body.destroy();
      return res.end();
    }
    await pipeline(object.Body,res);
  } catch (err) {
    if (res.destroyed || res.headersSent) return;
    if (err.name==="InvalidRange" || err.$metadata?.httpStatusCode===416) return res.sendStatus(416);
    if (["NoSuchKey","AccessDenied"].includes(err.name)) return res.sendStatus(404);
    next(err);
  }
};
