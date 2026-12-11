import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { sampleGrid } from "../world/terrain.js";
import { clamp } from "../math/random.js";

function makeTerrainTexture(grid) {
  const canvas=document.createElement("canvas");
  canvas.width=grid.width; canvas.height=grid.height;
  const ctx=canvas.getContext("2d"), image=ctx.createImageData(grid.width,grid.height);
  for(let i=0;i<grid.elevation.length;i++){
    const e=grid.elevation[i], land=grid.land[i], b=i*4;
    let r,g,bl;
    if(land){
      const h=clamp((e-0.005)/0.09,0,1);
      if(h>0.65){r=133;g=126;bl=112;}
      else if(h>0.30){r=105;g=119;bl=78;}
      else {r=75;g=119;bl=68;}
      const shade=(Math.sin(i*0.017)+Math.cos(i*0.031))*3;
      r+=shade;g+=shade;bl+=shade;
    }else{
      const d=clamp((-e)/0.06,0,1);
      r=13+d*5;g=77-d*35;bl=143-d*58;
    }
    image.data[b]=r;image.data[b+1]=g;image.data[b+2]=bl;image.data[b+3]=255;
  }
  ctx.putImageData(image,0,0);
  const tex=new THREE.CanvasTexture(canvas);
  tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=8;

  const maskCanvas=document.createElement("canvas");
  maskCanvas.width=grid.width; maskCanvas.height=grid.height;
  const maskCtx=maskCanvas.getContext("2d");
  const maskImage=maskCtx.createImageData(grid.width,grid.height);
  for(let i=0;i<grid.land.length;i++){
    const v=grid.land[i] ? 255 : 0, b=i*4;
    maskImage.data[b]=v; maskImage.data[b+1]=v;
    maskImage.data[b+2]=v; maskImage.data[b+3]=255;
  }
  maskCtx.putImageData(maskImage,0,0);
  const mask=new THREE.CanvasTexture(maskCanvas);
  return {texture:tex,mask};
}

function cloudTexture() {
  const w=512,h=256,c=document.createElement("canvas");c.width=w;c.height=h;
  const ctx=c.getContext("2d"),im=ctx.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=y/h;
    const n=Math.sin(u*31+Math.sin(v*13)*2)+Math.cos(v*37-u*9)+Math.sin((u+v)*67)*0.45;
    const a=clamp((n-0.55)*55,0,105),i=(y*w+x)*4;
    im.data[i]=245;im.data[i+1]=249;im.data[i+2]=255;im.data[i+3]=a;
  }
  ctx.putImageData(im,0,0);
  return new THREE.CanvasTexture(c);
}

export function createPlanet(scene, terrain) {
  const group=new THREE.Group();scene.add(group);
  const {texture,mask}=makeTerrainTexture(terrain);
  const geometry=new THREE.SphereGeometry(1,256,160);
  const pos=geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const lon=Math.atan2(z,x),lat=Math.asin(clamp(y,-1,1));
    const elevation=sampleGrid(terrain,lon,lat);
    const radius=1+elevation*0.65;
    pos.setXYZ(i,x*radius,y*radius,z*radius);
  }
  geometry.computeVertexNormals();
  const planet=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({map:texture,roughness:0.96}));
  group.add(planet);

  const oceanMaterial=new THREE.ShaderMaterial({
    uniforms:{uMask:{value:mask},uTime:{value:0}},
    vertexShader:`
      uniform float uTime;
      varying vec2 vUv;
      void main(){
        vUv=uv;
        vec3 p=position;
        float wave=sin(uv.x*190.0+uTime*1.4)*cos(uv.y*115.0-uTime)*0.00065;
        p+=normal*wave;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);
      }
    `,
    fragmentShader:`
      uniform sampler2D uMask;
      uniform float uTime;
      varying vec2 vUv;
      void main(){
        float land=texture2D(uMask,vUv).r;
        if(land>0.5) discard;
        float wave=(sin(vUv.x*420.0+uTime*1.8)+cos(vUv.y*270.0-uTime*1.3))*0.5;
        vec3 deep=vec3(0.012,0.095,0.20);
        vec3 shallow=vec3(0.035,0.30,0.43);
        vec3 water=mix(deep,shallow,clamp(0.35+wave*0.12,0.0,1.0));
        gl_FragColor=vec4(water,0.88);
      }
    `,
    transparent:true,depthWrite:false
  });
  const ocean=new THREE.Mesh(
    new THREE.SphereGeometry(1.0015,192,128),
    oceanMaterial
  );
  group.add(ocean);

  const clouds=new THREE.Mesh(
    new THREE.SphereGeometry(1.012,128,96),
    new THREE.MeshLambertMaterial({map:cloudTexture(),transparent:true,depthWrite:false,opacity:0.55})
  );
  group.add(clouds);

  const atmosphere=new THREE.Mesh(
    new THREE.SphereGeometry(1.045,96,64),
    new THREE.MeshBasicMaterial({color:0x438fd1,transparent:true,opacity:0.10,side:THREE.BackSide})
  );
  group.add(atmosphere);
  return {group,planet,ocean,oceanMaterial,clouds,atmosphere};
}
