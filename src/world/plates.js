import { makeRandom } from "../math/random.js";

export function createPlates(count, seed) {
  const random = makeRandom(seed ^ 0x51f15e);
  const plates = [];
  // Fibonacci-like distribution avoids clustering the initial plate seeds.
  for (let i=0; i<count; i++) {
    const y = 1 - 2*(i+0.5)/count;
    const angle = i*2.399963229728653 + (random()-0.5)*0.18;
    const r = Math.sqrt(1-y*y);
    plates.push({x:r*Math.cos(angle), y, z:r*Math.sin(angle), driftX:(random()-0.5), driftY:(random()-0.5)});
  }
  return plates;
}
export function nearestPlate(x,y,z,plates) {
  let first=-1, second=-1, best=-Infinity, next=-Infinity;
  for(let i=0;i<plates.length;i++){
    const p=plates[i], d=x*p.x+y*p.y+z*p.z;
    if(d>best){next=best;second=first;best=d;first=i;}
    else if(d>next){next=d;second=i;}
  }
  return {id:first, boundary:Math.max(0,1-(best-next)/0.035), neighbor:second};
}
