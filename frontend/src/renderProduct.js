import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { readModel } from "../../backend/utils/geometry.mjs";

export function renderProduct(canvas,bytes,finish,quality,night){
  const gl=canvas.getContext("webgl2",{alpha:true,antialias:true});
  if(!gl)throw Error("No WebGL2");
  const raw=bytes && readModel(bytes);
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.01,30);
  const room=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer);
  const lighting=pmrem.fromScene(room,.06);
  room.dispose();pmrem.dispose();
  scene.environment=lighting.texture;
  const geometry=raw?new T.BufferGeometry():new T.BoxGeometry(2,1.3,.16);
  if(raw){
    geometry.setAttribute("position",new T.BufferAttribute(raw.positions,3));
    if(raw.indices)geometry.setIndex(new T.BufferAttribute(raw.indices,1));
    geometry.center();geometry.computeVertexNormals();
  }
  geometry.computeBoundingSphere();
  const metallic=/aluminium|steel|acp/i.test(finish);
  const material=new T.MeshStandardMaterial({
    color:raw?new T.Color(...raw.color.slice(0,3)):metallic?0xb1b4bb:0x97172f,
    metalness:raw?.metalness??(metallic?.9:.08),roughness:raw?.roughness??(/flex|pvc/i.test(finish)?.72:.25),
    side:T.DoubleSide
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.scale.setScalar(1/Math.max(.0001,geometry.boundingSphere.radius));
  const key=new T.DirectionalLight(night?0xffb58b:0xffedd8,night?2:3);
  key.position.set(3,4,5);
  scene.add(mesh,key);
  camera.position.z=4;
  let yaw=-.26,tilt=.12;
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h||canvas.ownerDocument.hidden)return;
    const limit=({ultra:1440,high:1080})[quality]||800;
    const scale=Math.min(devicePixelRatio,limit/Math.max(w,h));
    renderer.setSize(Math.round(w*scale),Math.round(h*scale),false);
    camera.aspect=w/h;camera.position.z=4/Math.min(1,camera.aspect);camera.updateProjectionMatrix();
    mesh.rotation.set(tilt,yaw,0);
    renderer.render(scene,camera);
  }
  function move(e){
    const box=canvas.getBoundingClientRect();
    yaw=(e.clientX-box.left)/box.width-.5;tilt=(e.clientY-box.top)/box.height-.5;
    draw();
  }
  const resize=new ResizeObserver(draw);
  resize.observe(canvas);draw();
  canvas.addEventListener("pointermove",move);
  canvas.ownerDocument.addEventListener("visibilitychange",draw);
  return ()=>{resize.disconnect();canvas.removeEventListener("pointermove",move);
    canvas.ownerDocument.removeEventListener("visibilitychange",draw);
    geometry.dispose();material.dispose();lighting.dispose();renderer.dispose()};
}
