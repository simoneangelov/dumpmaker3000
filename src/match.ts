// Finds the photo in the library that an uploaded photo was edited from, by comparing the pictures themselves.
// It has to survive crops, turns, and changes of light and color, so it lines the two up and compares detail, not color.

/** A small grayscale picture, one number per pixel, row by row. */
export type Gray={w:number;h:number;d:Float32Array};
/** Long side of the pictures `likeness` expects. */
export const GRAY_SIDE=160;
const COARSE=32,COARSE_BLUR=3,FINE=112,SMALLEST_CROP=.35,STEP=.93;
/** From here on it is the same picture, so there is no need to look further. */
const SURE=.8;

/** Average the pixels that fall into each new pixel, so shrinking doesn't invent detail. */
export function resize(g:Gray,w:number,h:number):Gray{
 const cols=spans(g.w,w),rows=spans(g.h,h),mid=new Float32Array(w*g.h),d=new Float32Array(w*h);
 for(let y=0;y<g.h;y++)for(let x=0;x<w;x++){let v=0;for(const [i,k] of cols[x])v+=g.d[y*g.w+i]*k;mid[y*w+x]=v}
 for(let y=0;y<h;y++)for(const [i,k] of rows[y])for(let x=0;x<w;x++)d[y*w+x]+=mid[i*w+x]*k;
 return {w,h,d};
}
/** For each of `to` output pixels, the input pixels it covers and how much each one counts. */
function spans(from:number,to:number){
 const step=from/to;
 return Array.from({length:to},(_,i)=>{
  const a=i*step,b=(i+1)*step,out:[number,number][]=[];
  if(step<1){const c=Math.min(from-1,Math.max(0,(a+b)/2-.5)),lo=Math.floor(c),k=c-lo;out.push([lo,1-k]);if(k)out.push([lo+1,k]);return out}
  for(let j=Math.floor(a);j<b-1e-6&&j<from;j++)out.push([j,(Math.min(b,j+1)-Math.max(a,j))/step]);
  return out;
 });
}
/** Turn a quarter circle clockwise. */
export function quarterTurn(g:Gray):Gray{const d=new Float32Array(g.d.length);for(let y=0;y<g.h;y++)for(let x=0;x<g.w;x++)d[x*g.h+(g.h-1-y)]=g.d[y*g.w+x];return {w:g.h,h:g.w,d};}

/** Keep only how each pixel differs from its surroundings. Without this, any two photos with a bright sky look alike. */
function detail(g:Gray,r:number):Gray{
 const {w,h}=g,sum=new Float64Array((w+1)*(h+1)),d=new Float32Array(w*h);
 for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=g.d[y*w+x];sum[(y+1)*(w+1)+x+1]=sum[y*(w+1)+x+1]+row}}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const x0=Math.max(0,x-r),x1=Math.min(w,x+r+1),y0=Math.max(0,y-r),y1=Math.min(h,y+r+1);d[y*w+x]=g.d[y*w+x]-(sum[y1*(w+1)+x1]-sum[y0*(w+1)+x1]-sum[y1*(w+1)+x0]+sum[y0*(w+1)+x0])/((x1-x0)*(y1-y0))}
 return {w,h,d};
}
/** Detail of the original, with running totals so any part's average and contrast can be read off at once. */
type Field=Gray&{sum:Float64Array;squares:Float64Array};
function field(g:Gray):Field{
 const {w,h,d}=g,sum=new Float64Array((w+1)*(h+1)),squares=new Float64Array((w+1)*(h+1));
 for(let y=0;y<h;y++){let a=0,b=0;for(let x=0;x<w;x++){const v=d[y*w+x],i=(y+1)*(w+1)+x+1;a+=v;b+=v*v;sum[i]=sum[i-w-1]+a;squares[i]=squares[i-w-1]+b}}
 return {...g,sum,squares};
}
/** Detail of the edited photo, scaled so that its values average 0 and their squares add up to 1. All zero when it is blank. */
function unit(g:Gray):Gray{const n=g.d.length,mean=g.d.reduce((a,v)=>a+v,0)/n,size=g.d.reduce((a,v)=>a+(v-mean)**2,0);return {...g,d:g.d.map(v=>size<n*.25?0:(v-mean)/Math.sqrt(size))}}
/** Correlation of `t` with the part of `g` whose top left corner is (ox, oy): 1 is the same picture, 0 is unrelated. */
function correlate(g:Field,t:Gray,ox:number,oy:number){
 const n=t.w*t.h,W=g.w+1,a=oy*W+ox,b=a+t.w,c=a+t.h*W,e=c+t.w,sum=g.sum[e]-g.sum[b]-g.sum[c]+g.sum[a],spread=g.squares[e]-g.squares[b]-g.squares[c]+g.squares[a]-sum*sum/n;
 if(spread<n*.25)return 0;
 let ab=0;for(let y=0,j=0;y<t.h;y++){let i=(y+oy)*g.w+ox;for(let x=0;x<t.w;x++)ab+=g.d[i++]*t.d[j++]}
 return ab/Math.sqrt(spread);
}
type Prepared={coarse:Field;fine:Field};
const prepared=new WeakMap<Gray,Prepared>(),templates=new WeakMap<Gray,Map<string,Gray>>();
const fit=(g:Gray,side:number)=>{const k=side/Math.max(g.w,g.h);return resize(g,Math.max(1,Math.round(g.w*k)),Math.max(1,Math.round(g.h*k)))};
function prepare(g:Gray){let p=prepared.get(g);if(!p)prepared.set(g,p={coarse:field(detail(fit(g,COARSE),COARSE_BLUR)),fine:field(detail(fit(g,FINE),6))});return p}
function template(g:Gray,w:number,h:number,r:number){let m=templates.get(g);if(!m)templates.set(g,m=new Map());const key=`${w}/${h}/${r}`;let t=m.get(key);if(!t)m.set(key,t=unit(detail(resize(g,w,h),r)));return t}

type Hit={score:number;x:number;y:number;s:number};
/** Try `edited` as a crop covering `s` of the original's width, for each scale and position given. */
function search(g:Field,edited:Gray,r:number,scales:number[],around?:{x:number;y:number;by:number}):Hit{
 let best:Hit={score:0,x:0,y:0,s:1};
 for(const s of scales){
  const w=Math.min(g.w,Math.round(g.w*s)),h=Math.round(g.w*s*edited.h/edited.w);
  if(w<6||h<6||h>g.h+1)continue;
  const t=template(edited,w,Math.min(h,g.h),r),mx=g.w-t.w,my=g.h-t.h;
  const [x0,x1,y0,y1]=around?[Math.max(0,Math.round(around.x*g.w)-around.by),Math.min(mx,Math.round(around.x*g.w)+around.by),Math.max(0,Math.round(around.y*g.h)-around.by),Math.min(my,Math.round(around.y*g.h)+around.by)]:[0,mx,0,my];
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const score=correlate(g,t,x,y);if(score>best.score)best={score,x:x/g.w,y:y/g.h,s}}
 }
 return best;
}
/** Turn a picture by a few degrees, keeping its size. The corners that open up repeat the nearest edge. */
function tilt(g:Gray,degrees:number):Gray{
 const {w,h}=g,d=new Float32Array(w*h),a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a),cx=(w-1)/2,cy=(h-1)/2;
 const at=(v:number,max:number)=>Math.min(max,Math.max(0,v));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=at(cx+(x-cx)*c-(y-cy)*s,w-1),v=at(cy+(x-cx)*s+(y-cy)*c,h-1),x0=Math.floor(u),y0=Math.floor(v),x1=Math.min(w-1,x0+1),y1=Math.min(h-1,y0+1),p=u-x0,q=v-y0;d[y*w+x]=(g.d[y0*w+x0]*(1-p)+g.d[y0*w+x1]*p)*(1-q)+(g.d[y1*w+x0]*(1-p)+g.d[y1*w+x1]*p)*q}
 return {w,h,d};
}
const mirror=({w,h,d}:Gray):Gray=>({w,h,d:d.map((_,i)=>d[i-i%w+w-1-i%w])});
const TILTS=[2.5,-2.5,5,-5,7.5,-7.5,10,-10,12.5,-12.5,15,-15];
function compare(original:Gray,edited:Gray){
 const o=prepare(original),widest=Math.min(1,original.h/original.w*edited.w/edited.h),scales:number[]=[];
 for(let s=widest;s>=SMALLEST_CROP;s*=STEP)scales.push(s);
 const rough=search(o.coarse,edited,COARSE_BLUR,scales);
 if(rough.score<.35)return rough.score*.5;
 const near=[.92,.94,.96,.98,1,1.02,1.04,1.06,1.08].map(k=>Math.min(widest,rough.s*k));
 return search(o.fine,edited,6,[...new Set(near)],{x:rough.x,y:rough.y,by:5}).score;
}
/** How much `edited` looks like `original`, or like a crop of it, from 0 to 1. `thorough` also tries it straightened, rotated and flipped, which takes many times longer. */
export function likeness(original:Gray,edited:Gray,thorough=false):number{
 let best=compare(original,edited);if(!thorough||best>=SURE)return best;
 const variants=[...TILTS.map(a=>()=>compare(tilt(original,a),edited)),()=>compare(original,mirror(edited)),...[1,2,3].map(n=>()=>{let e=edited;for(let i=0;i<n;i++)e=quarterTurn(e);return compare(original,e)})];
 for(const v of variants){best=Math.max(best,v());if(best>=SURE)break}
 return best;
}
