import {MAX_PIXELS,MAX_SIDE,placement,ratios,wholePixels} from './geometry';
import type {Photo,Slide,Dump} from './db';
import {neutral,type Adjustments,type Stamp} from './model';
const clamp=(n:number)=>Math.max(0,Math.min(255,n));
export function stampText(s:Stamp){if(!/^\d{4}-\d{2}-\d{2}/.test(s.date))return '';const [year,month,day]=s.date.slice(0,10).split('-');const date=s.format==='ymd'?`'${year.slice(-2)} ${month} ${day}`:s.format==='mdy'?`${month}.${day}.${year.slice(-2)}`:`${['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][+month-1]} ${day} ${year}`;return date+(s.time&&s.date.length>=16?' '+s.date.slice(11,16):'');}
export function pristine(photo:Photo,s:Slide,d:Dump){const a={...neutral,...s.adjust};return !s.border&&!s.stamp?.enabled&&Math.abs(photo.width/photo.height-ratios[d.shape])<.003&&Object.keys(neutral).every(k=>a[k as keyof Adjustments]===neutral[k as keyof Adjustments]);}
export function applyPixels(ctx:CanvasRenderingContext2D,w:number,h:number,a:Adjustments,mean?:number[]){
 const needs=Object.entries(a).some(([k,v])=>!['rotate','straighten','flipX','flipY','matchMean'].includes(k)&&v!==0);if(!needs)return;
 // Work in row strips, so pixel processing does not allocate a second full-resolution image.
 for(let top=0;top<h;top+=64){const rows=Math.min(64,h-top),im=ctx.getImageData(0,top,w,rows),d=im.data;const source=a.sharpen?new Uint8ClampedArray(d):null;
 for(let i=0;i<d.length;i+=4){const x=(i/4)%w,y=top+Math.floor(i/4/w);let rgb=[d[i],d[i+1],d[i+2]];const lum=(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722)/255;
 const shadow=(1-lum)**2,highlight=lum**2;const tone=a.brightness*.5+a.shadows*shadow*.6+a.highlights*highlight*.6+a.whites*lum**4*.7+a.blacks*(1-lum)**4*.7;
 rgb=rgb.map((v,c)=>{let n=v*2**(a.exposure/50);n=(n-128)*(1+a.contrast/100)+128+tone;n+=c===0?a.warmth*.45-a.tint*.1:c===1?a.tint*.35:-a.warmth*.45-a.tint*.1;if(a.match&&a.matchMean&&mean)n+=(a.matchMean[c]-mean[c])*a.match/100;return n});
 const grey=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;const spread=(Math.max(...rgb)-Math.min(...rgb))/255;const sat=1+a.saturation/100+a.vibrance/100*(1-spread);const vignette=1-a.vignette/100*Math.min(1,((x/w-.5)**2+(y/h-.5)**2)*2);const noise=(((Math.imul(x+1,374761393)^Math.imul(y+1,668265263))>>>0)%1000/1000-.5)*a.grain*.6;
 for(let c=0;c<3;c++){let v=grey+(rgb[c]-grey)*sat;v=v*(1-a.fade/160)+a.fade*.7;v=v*vignette+noise;if(source&&x>0&&x<w-1)v+=(source[i+c]-(source[i-4+c]+source[i+4+c])/2)*a.sharpen/100;d[i+c]=clamp(v)} }
 ctx.putImageData(im,0,top);
 }
}
export async function renderPhoto(photo:Photo,slide:Slide,dump:Pick<Dump,'shape'>,width=1080,thumbnail=false,colorSpace:PredefinedColorSpace='srgb'){
 const canvas=document.createElement('canvas');const height=Math.round(width/ratios[dump.shape]);if(width>MAX_SIDE||height>MAX_SIDE||width*height>MAX_PIXELS)throw new Error('This edited image is too large for a reliable browser canvas. Download the untouched originals instead.');canvas.width=width;canvas.height=height;
 const a={...neutral,...slide.adjust};const source=thumbnail?photo.thumb:photo.blob;const bitmap=await createImageBitmap(source);try{
 const quarter=((a.rotate%360)+360)%360;const rotated=quarter===90||quarter===270;const sw=rotated?bitmap.height:bitmap.width,sh=rotated?bitmap.width:bitmap.height;
 const work=document.createElement('canvas');const fill=Math.max(width/sw,height/sh),scale=fill>.999?1:fill;work.width=Math.max(1,Math.round(sw*scale));work.height=Math.max(1,Math.round(sh*scale));const wc=work.getContext('2d',{willReadFrequently:true,colorSpace})!;wc.translate(work.width/2,work.height/2);wc.rotate(quarter*Math.PI/180);wc.scale(a.flipX?-1:1,a.flipY?-1:1);wc.drawImage(bitmap,-bitmap.width*scale/2,-bitmap.height*scale/2,bitmap.width*scale,bitmap.height*scale);wc.setTransform(1,0,0,1,0,0);applyPixels(wc,work.width,work.height,a,photo.mean);
 const ctx=canvas.getContext('2d',{colorSpace});if(!ctx)throw new Error('Not enough memory to render this photo. Download the untouched originals instead.');ctx.fillStyle=slide.color;ctx.fillRect(0,0,width,height);
 if(slide.background==='blur'){ctx.save();ctx.filter=`blur(${Math.max(5,width*.025)}px)`;const bp=placement(work.width,work.height,width*1.15,height*1.15,'cover',0);ctx.drawImage(work,bp.x-width*.075,bp.y-height*.075,bp.w,bp.h);ctx.restore();}
 const p=wholePixels(placement(work.width,work.height,width,height,slide.fit,slide.border,slide.x,slide.y),work.width,work.height);ctx.save();ctx.beginPath();ctx.rect(0,p.clipY,width,p.clipH);ctx.clip();ctx.translate(width/2,height/2);ctx.rotate(a.straighten*Math.PI/180);const zoom=1+Math.abs(Math.sin(a.straighten*Math.PI/180))*.7;ctx.scale(zoom,zoom);ctx.drawImage(work,p.x-width/2,p.y-height/2,p.w,p.h);ctx.restore();work.width=1;work.height=1;
 if(slide.stamp?.enabled){const s=slide.stamp,text=stampText(s);const size=width*.043;ctx.save();ctx.font=`${s.style==='digital'?'bold ':s.style==='film'?'italic ':''}${size}px ${s.style==='type'?'serif':'monospace'}`;ctx.textAlign='right';ctx.fillStyle=s.color;ctx.shadowColor=s.color;ctx.shadowBlur=s.vintage/100*width*.012;ctx.globalAlpha=1-s.vintage/500;ctx.fillText(text,width*.95,height-width*.065,width*.9);if(s.style==='film'||s.style==='lcd'){ctx.globalAlpha=s.vintage/600;ctx.fillText(text,width*.95+size*.04,height-width*.065+size*.03,width*.9)}ctx.restore();}
 return canvas;
 }finally{bitmap.close()}
}
