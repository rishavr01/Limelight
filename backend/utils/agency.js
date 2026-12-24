const storage = require("./storage");
const Audit = require("../models/AuditLog");
const cloud = require("cloudinary").v2;
const { check } = require("./relationships");
const requireCloudinary = () => {
  if(!["CLOUDINARY_CLOUD_NAME","CLOUDINARY_API_KEY","CLOUDINARY_API_SECRET"].every(key=>process.env[key]))throw Object.assign(new Error("Media storage is not configured"),{status:503,code:"MEDIA_STORAGE_UNAVAILABLE"});
};
exports.run = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
exports.audit = (req, action, module, id, details) =>
  Audit.create({ user: req.user._id, userName: req.user.name, action, module, recordId: id, details });
exports.upload = require("multer")({
  limits: { fileSize: 8 * 1024 * 1024, files: 1, fields: 18, fieldSize: 16384 },
}).single("file");
exports.photo = async (file, folder, privateFile = false) => {
  check(
    file && ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype),
    "Select a JPEG, PNG or WebP",
  );
  if (!storage.enabled()) requireCloudinary();
  const ext = storage.imageExtension(file);
  if (storage.enabled()) return storage.put(file, folder, ext);
  return new Promise((resolve, reject) =>
    cloud.uploader
      .upload_stream(
        {
          folder: "limelight/" + folder,
          type: privateFile ? "authenticated" : "upload",
          allowed_formats: ["jpg", "jpeg", "png", "webp"],
          transformation: [
            { width: 1920, height: 1920, crop: "limit", quality: "auto", fetch_format: "webp" },
          ],
        },
        (err, result) => (err ? reject(err) : resolve(result)),
      )
      .end(file.buffer),
  );
};
exports.privatePdf = async file => {
  check(file.buffer.toString("latin1",0,5)==="%PDF-", "Invalid PDF");
  if (storage.enabled()) return storage.put(file,"enquiries","pdf");
  requireCloudinary();
  return new Promise((resolve,reject)=>cloud.uploader.upload_stream({
    folder:"limelight/enquiries",type:"authenticated",resource_type:"raw",public_id:require("node:crypto").randomUUID()+".pdf"
  },(err,result)=>err?reject(err):resolve(result)).end(file.buffer));
};
exports.privateUrl = (id,kind,area) => storage.isS3(id) ? storage.sign(id,area) : cloud.url(id, { resource_type:kind==="pdf"?"raw":"image", type:"authenticated", secure:true, sign_url:true });
exports.publicAsset = async (file, folder) => {
  if(folder==="Models"){
    if (storage.enabled()) return {...await storage.put(file,"website","glb"),kind:"model"};
    requireCloudinary();
    const result=await new Promise((resolve,reject)=>cloud.uploader.upload_stream({
      resource_type:"raw",folder:"limelight/website/Models",public_id:require("node:crypto").randomUUID()+".glb"
    },(err,value)=>err?reject(err):resolve(value)).end(file.buffer));
    return {...result,kind:"model"};
  }
  if (!["Videos", "Documents"].includes(folder)) return photoAsset(file);
  const video = folder === "Videos";
  check(
    file &&
      (video
        ? file.mimetype === "video/mp4" && file.buffer.length >= 16 && file.buffer.readUInt32BE() >= 16 && file.buffer.readUInt32BE() <= file.buffer.length && file.buffer.toString("latin1", 4, 8) === "ftyp"
        : file.mimetype === "application/pdf" && file.buffer.toString("latin1", 0, 5) === "%PDF-"),
    "Check file type and folder",
  );
  if (storage.enabled()) return {...await storage.put(file,"website",video?"mp4":"pdf"),kind:video?"video":"document"};
  requireCloudinary();
  const options = {
    folder: "limelight/website/" + folder,
    resource_type: video ? "video" : "image",
    allowed_formats: [video ? "mp4" : "pdf"],
  };
  if (video) options.transformation = [{ width: 1280, height: 1280, crop: "limit", quality: "auto" }];
  const result = await new Promise((resolve, reject) =>
    cloud.uploader
      .upload_stream(options, (err, value) => (err ? reject(err) : resolve(value)))
      .end(file.buffer),
  );
  return { ...result, kind: video ? "video" : "document" };
};
async function photoAsset(file) {
  return { ...(await exports.photo(file, "website")), kind: "image" };
}
