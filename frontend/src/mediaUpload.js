import {websiteApi} from "./services/api";

export async function uploadMedia(file,folder,say=()=>{}){
  let upload=file;
  if(!["Documents","Videos","Models"].includes(folder)){
    const bitmap=await createImageBitmap(file);
    const canvas=document.createElement("canvas"),scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,bitmap.width*scale);canvas.height=Math.max(1,bitmap.height*scale);
    canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",.88));
    if(!blob)throw Error("Cannot encode image");
    upload=new File([blob],file.name+".webp",{type:"image/webp"});
  }
  for(let attempt=0;;attempt++)try{
    return await websiteApi.postForm("/site/media",{file:upload,folder},{onUploadProgress:e=>say(Math.round(100*e.loaded/(e.total||1))+"%")});
  }catch(error){
    const status=error.response?.status,permanent=error.response?.data?.code==="MEDIA_STORAGE_UNAVAILABLE";
    if(permanent||attempt>=2||!(status==null||[502,503,504].includes(status)))throw error;
    say(`Temporary media service issue · retry ${attempt+1}/2`);
    await new Promise(resolve=>setTimeout(resolve,250*2**attempt));
  }
}
