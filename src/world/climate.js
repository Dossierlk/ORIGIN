// Climate system scaffold. Later phases will add energy balance, circulation,
// humidity, precipitation and ocean-atmosphere coupling.
export function initialClimate(terrain, world) {
  const {width,height}=terrain;
  const temperature=new Float32Array(width*height);
  for(let y=0;y<height;y++){
    const latitude=Math.abs((0.5-(y+0.5)/height)*Math.PI);
    const base=30-42*Math.sin(latitude);
    for(let x=0;x<width;x++) temperature[y*width+x]=base;
  }
  return {temperature, model:"latitude-based baseline; seasonal and circulation physics pending"};
}
