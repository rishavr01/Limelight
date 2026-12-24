// Explicit operator opt-in only. Never load dotenv or include in npm test.
const { randomUUID } = require("node:crypto");
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");

async function smoke() {
  if (process.argv[2] !== "--confirm-limelight-s3-bucket") {
    console.error("No confirmation flag supplied. No AWS calls made.");
    process.exitCode = 2;
    return;
  }
  const client = new S3Client({region:"ap-southeast-2"});
  const target = {Bucket:"limelight-s3-bucket", Key:"limelight/website/smoke-"+randomUUID()+".txt"};
  const Body = Buffer.from("Limelight storage verification");
  let created = false;
  try {
    await client.send(new PutObjectCommand({...target,Body,ContentType:"text/plain",IfNoneMatch:"*"}));
    created = true;
    const result = await client.send(new GetObjectCommand(target));
    const bytes = Buffer.from(await result.Body.transformToByteArray());
    if (!bytes.equals(Body) || result.ServerSideEncryption !== "AES256") throw Error("Verification failed");
    console.log("Upload, read and SSE-S3 verified");
  } finally {
    try {
      if (created) {
        await client.send(new DeleteObjectCommand(target));
        console.log("Deleted smoke object");
      }
    } catch (error) {
      console.error("Cleanup failed for",target.Key);
      throw error;
    } finally {
      client.destroy();
    }
  }
}
smoke().catch(()=>{console.error("Smoke test failed");process.exitCode=1;});
