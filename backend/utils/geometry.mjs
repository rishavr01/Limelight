// Restricted GLB profile for one static, untextured product on the billboard.
// Interpret only numeric geometry and material factors. No external resource loader.
export function readModel(bytes){
  const requireValid=value=>{if(!value)throw Error("Use a self-contained GLB 2.0 with one static triangle mesh and baked transforms (max 60,000 triangles).")};
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const uint=i=>data.getUint32(i,true);
  requireValid(bytes.length>=48 && bytes.length<=8388608 && uint(0)===0x46546c67 && uint(4)===2 && uint(8)===bytes.length && uint(16)===0x4e4f534a);
  const end=20+uint(12);
  requireValid(end<524288 && end+8<bytes.length && uint(end+4)===0x004e4942 && end+8+uint(end)===bytes.length);
  const glb=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  requireValid(glb.asset.version==="2.0" && glb.buffers.length===1 && !glb.buffers[0].uri && !glb.images?.length && !glb.animations?.length && !glb.extensionsRequired?.length && glb.meshes.length===1 && glb.meshes[0].primitives.length===1);
  const primitive=glb.meshes[0].primitives[0];
  requireValid((primitive.mode??4)===4 && !primitive.targets && !primitive.extensions);
  function values(index,n){
    const accessor=glb.accessors[index], view=glb.bufferViews[accessor.bufferView];
    const Type=n===3?Float32Array:({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array})[accessor.componentType];
    requireValid(Type && (n!==3||accessor.componentType===5126) && accessor.type===(n===3?"VEC3":"SCALAR") && !accessor.sparse && view.buffer===0);
    const count=accessor.count,start=view.byteOffset??0,offset=accessor.byteOffset??0;
    const width=n*Type.BYTES_PER_ELEMENT;
    requireValid([start,offset,count,view.byteLength].every(v=>Number.isSafeInteger(v)&&v>=0) && count>0 && count<=180000 && (!view.byteStride||view.byteStride===width) && offset+count*width<=view.byteLength && start+view.byteLength<=uint(end));
    return new Type(bytes.buffer,bytes.byteOffset+end+8+start+offset,count*n);
  }
  const positions=values(primitive.attributes.POSITION,3);
  const indices=primitive.indices==null?null:values(primitive.indices,1);
  requireValid(positions.every(x=>Number.isFinite(x)&&Math.abs(x)<1e6) && (indices?indices.length:positions.length/3)%3===0 && (!indices||indices.every(i=>i<positions.length/3)));
  const pbr=glb.materials?.[primitive.material]?.pbrMetallicRoughness||{};
  const color=pbr.baseColorFactor||[.7,.4,.18,1];
  const metalness=pbr.metallicFactor??.45,roughness=pbr.roughnessFactor??.38;
  requireValid(Array.isArray(color)&&color.length===4&&[...color,metalness,roughness].every(x=>Number.isFinite(x)&&x>=0&&x<=1));
  return {positions,indices,color,metalness,roughness};
}
