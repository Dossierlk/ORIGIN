import { makeRandom, clamp, smoothstep, hash3 } from "../math/random.js";
import { createPlates, nearestPlate } from "./plates.js";

function fbm(x,y,z,seed){
  let sum=0, amp=0.55, freq=1;
  for(let i=0;i<5;i++){
    sum += hash3(x*freq,y*freq,z*freq,seed+i*17)*amp;
    freq*=2.03; amp*=0.5;
  }
  return sum;
}
function ridged(x,y,z,seed){
  const n=fbm(x,y,z,seed);
  return 1-Math.abs(n);
}
function dot(a,b){return a.x*b.x+a.y*b.y+a.z*b.z;}

export function generateTerrain(world, width=512, height=256) {
  const random=makeRandom(world.seed);
  const plates=createPlates(world.plateCount,world.seed);
  const continents=[];
  // Several broad continental nuclei; their shapes are distorted by multi-scale noise.
  for(let i=0;i<7;i++){
    const y=random()*1.7-0.85, angle=random()*Math.PI*2;
    const r=Math.sqrt(1-y*y);
    continents.push({x:r*Math.cos(angle),y,z:r*Math.sin(angle),radius:0.48+random()*0.30});
  }

  const count=width*height;
  const scores=new Float32Array(count);
  const coords=new Array(count);
  let k=0;
  for(let py=0;py<height;py++){
    const lat=(0.5-(py+0.5)/height)*Math.PI, cy=Math.sin(lat), cr=Math.cos(lat);
    for(let px=0;px<width;px++){
      const lon=((px+0.5)/width-0.5)*Math.PI*2;
      const p={x:cr*Math.cos(lon),y:cy,z:cr*Math.sin(lon)};
      let continental=-2;
      for(const c of continents){
        const angular=1-dot(p,c);
        continental=Math.max(continental, 1-angular/c.radius);
      }
      const broad=fbm(p.x*2.2,p.y*2.2,p.z*2.2,world.seed);
      const detail=fbm(p.x*8,p.y*8,p.z*8,world.seed+91);
      scores[k]=continental + broad*0.20 + detail*0.045;
      coords[k]=p;
      k++;
    }
  }

  const sorted=Array.from(scores).sort((a,b)=>b-a);
  const threshold=sorted[Math.floor(count*(1-world.oceanFraction))];
  const elevation=new Float32Array(count);
  const land=new Uint8Array(count);
  const plateIds=new Uint8Array(count);
  const boundary=new Float32Array(count);

  for(let i=0;i<count;i++){
    const p=coords[i], isLand=smoothstep(threshold-0.025,threshold+0.025,scores[i]);
    const plate=nearestPlate(p.x,p.y,p.z,plates);
    const low=fbm(p.x*5,p.y*5,p.z*5,world.seed+211);
    const high=ridged(p.x*13,p.y*13,p.z*13,world.seed+411);
    const collision=plate.boundary*isLand;
    const mountain=collision*(0.025+high*0.075);
    const plains=isLand*(0.004+Math.max(0,low)*0.018);
    const basin=-(1-isLand)*(0.012+Math.abs(low)*0.035);
    elevation[i]=plains+mountain+basin;
    land[i]=isLand>0.5?1:0;
    plateIds[i]=plate.id;
    boundary[i]=plate.boundary;
  }
  return {width,height,elevation,land,plateIds,boundary,plates,threshold};
}

export function sampleGrid(grid, lon, lat, field="elevation") {
  const x=((lon/(Math.PI*2)+0.5)*grid.width+grid.width)%grid.width;
  const y=clamp((0.5-lat/Math.PI)*grid.height,0,grid.height-1);
  const x0=Math.floor(x), x1=(x0+1)%grid.width, y0=Math.floor(y), y1=Math.min(grid.height-1,y0+1);
  const tx=x-x0, ty=y-y0, a=grid[field];
  const v00=a[y0*grid.width+x0],v10=a[y0*grid.width+x1],v01=a[y1*grid.width+x0],v11=a[y1*grid.width+x1];
  return (v00*(1-tx)+v10*tx)*(1-ty)+(v01*(1-tx)+v11*tx)*ty;
}
