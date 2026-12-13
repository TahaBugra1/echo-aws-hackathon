// Low-resolution procedural dust is baked once on resize. The live light,
// currents and traveling fronts are composited over it by the main renderer.
const lattice=new Float32Array(256*256);
let state=71361;
function random(){ state=(Math.imul(state,1664525)+1013904223)>>>0; return state/4294967296; }
for(let i=0;i<lattice.length;i++)lattice[i]=random();
function noise(x:number,y:number){
  const ix=Math.floor(x),iy=Math.floor(y);
  let u=x-ix,v=y-iy;
  u=u*u*(3-2*u);v=v*v*(3-2*v);
  const a=(iy&255)*256, b=((iy+1)&255)*256;
  const left=ix&255,right=(ix+1)&255;
  return (lattice[a+left]*(1-u)+lattice[a+right]*u)*(1-v)
    +(lattice[b+left]*(1-u)+lattice[b+right]*u)*v;
}
export function atmosphereTexture(width:number,height:number):HTMLCanvasElement {
  const tile=document.createElement('canvas');
  tile.width=Math.min(640,width);tile.height=Math.max(1,Math.round(tile.width*height/Math.max(1,width)));
  const g=tile.getContext('2d')!;
  const data=g.createImageData(tile.width,tile.height);
  for(let row=0;row<tile.height;row++){
    const y=row/tile.height;
    for(let col=0;col<tile.width;col++){
      const x=col/tile.width, k=4*(col+row*tile.width);
      const a=noise(6*x+33,5*y+1), b=noise(14*x+3*a,12*y+2*a);
      const c=noise(40*x+4*b,35*y+3*a), fine=noise(116*x+3*c,83*y+4*b);
      const line=.72+.077*Math.sin(7*x+.9)+.12*(a-.5)+.067*(b-.5);
      const distance=y-line;
      const haze=Math.exp(-distance*distance*67)*(.23+.77*c);
      const vein=Math.exp(-Math.abs(distance+.023*(c-.5)+.006*(fine-.5))*92);
      const cloud=(haze*(a*.42+b*.31+c*.17+fine*.1)**3.6*94+vein*(b*c)**1.15*76);
      const blue=.5+.5*Math.sin(x*8+a);
      data.data[k]=4+cloud*(1.35-.83*blue);
      data.data[k+1]=4+cloud*(.23+.28*blue);
      data.data[k+2]=13+cloud*1.9;data.data[k+3]=255;
    }
  }
  g.putImageData(data,0,0);
  return tile;
}

