// Phase 1 hydrology foundation.
// Computes a downhill receiver for each land cell. This is a first-pass
// drainage network, not yet a full fluid or erosion simulation.
export function buildDrainage(terrain) {
  const {width:w,height:h,elevation,land}=terrain;
  const receiver=new Int32Array(w*h); receiver.fill(-1);
  const flow=new Float32Array(w*h);
  for(let i=0;i<w*h;i++) flow[i]=land[i] ? 1 : 0;
  const offsets=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
  for(let y=1;y<h-1;y++){
    for(let x=0;x<w;x++){
      const i=y*w+x;
      if(!land[i]) continue;
      let lowest=elevation[i], target=-1;
      for(const [dx,dy] of offsets){
        const nx=(x+dx+w)%w, ny=y+dy, ni=ny*w+nx;
        if(elevation[ni]<lowest){lowest=elevation[ni];target=ni;}
      }
      receiver[i]=target;
    }
  }
  const order=Array.from({length:w*h},(_,i)=>i).sort((a,b)=>elevation[b]-elevation[a]);
  for(const i of order){
    const to=receiver[i];
    if(to>=0) flow[to]+=flow[i];
  }
  return {receiver,flow};
}
