export type Shape = '3:4'|'4:5'|'1:1'|'4:3'|'1.91:1';
// Instagram post shapes: every photo in the dump is cropped to the chosen width:height.
export const shapes:{shape:Shape;name:string}[]=[{shape:'4:5',name:'Portrait'},{shape:'3:4',name:'Tall'},{shape:'1:1',name:'Square'},{shape:'4:3',name:'Landscape'},{shape:'1.91:1',name:'Wide'}];
export const ratios: Record<Shape,number> = {'3:4':3/4,'4:5':4/5,'1:1':1,'4:3':4/3,'1.91:1':1.91};
export function placement(sw:number,sh:number,w:number,h:number,fit:'cover'|'contain',border:number,x=50,y=50){
 const innerH=h*(1-2*border); const scale=fit==='contain'?Math.min(w/sw,innerH/sh):Math.max(w/sw,innerH/sh);
 const dw=sw*scale,dh=sh*scale;
 return {x:(w-dw)*x/100,y:h*border+(innerH-dh)*y/100,w:dw,h:dh,clipY:h*border,clipH:innerH};
}
/** At full size, moves the photo onto whole pixels. A fraction of a pixel off, the browser blends neighboring pixels and softens it. */
export function wholePixels(p:ReturnType<typeof placement>,sw:number,sh:number):ReturnType<typeof placement>{
 if(Math.abs(p.w-sw)>1.5||Math.abs(p.h-sh)>1.5)return p;
 const x=Math.round(p.x),y=Math.round(p.y),fits=sh<=p.clipH+1;
 // The bars end on whole pixels too, without shaving a row off a photo that fits between them.
 const top=Math.round(p.clipY),bottom=Math.round(p.clipY+p.clipH),clipY=fits?Math.min(top,y):top,clipH=(fits?Math.max(bottom,y+sh):bottom)-clipY;
 return {x,y,w:sw,h:sh,clipY,clipH};
}
/** Rounds so a crop never needs more pixels than the photo has, and a whole photo never gets fewer. */
export function nativeOutputWidth(width:number,height:number,ratio:number,fit:'cover'|'contain',border:number,rotation=0,straighten=0){const [w,h]=rotation%180?[height,width]:[width,height];const framed=h*ratio/(1-2*border);const zoom=1+Math.abs(Math.sin(straighten*Math.PI/180))*.7;return Math.max(1,fit==='contain'?Math.ceil(Math.max(w,framed)/zoom-1e-6):Math.floor(Math.min(w,framed)/zoom+1e-6));}
/** The largest canvas we ask a browser for. Big enough for an edited 48MP phone photo. */
export const MAX_SIDE=16384,MAX_PIXELS=8192*8192;
/** Narrows an export so its canvas stays within those limits. */
export function canvasWidth(width:number,ratio:number){const height=width/ratio;return Math.floor(width*Math.min(1,MAX_SIDE/width,MAX_SIDE/height,Math.sqrt(MAX_PIXELS/(width*height))*.9999))}
const commonRatios:[number,string][]=[[1,'1:1'],[4/3,'4:3'],[3/2,'3:2'],[16/9,'16:9'],[1.91,'1.91:1'],[3/4,'3:4'],[2/3,'2:3'],[9/16,'9:16'],[4/5,'4:5'],[5/4,'5:4']];
export function ratioLabel(r:number){const hit=commonRatios.find(([v])=>Math.abs(v-r)/v<.02);return hit?hit[1]:`${r.toFixed(2)}:1`}
// Plain-language explanation of what the post shape does to one photo.
export function cropNote(photoRatio:number,shape:Shape,fit:'cover'|'contain'){
 const frame=ratios[shape],name=shapes.find(s=>s.shape===shape)?.name||shape,kind=Math.abs(photoRatio-1)<.02?'square':photoRatio>1?'landscape':'portrait';
 const intro=`This photo is ${ratioLabel(photoRatio)} ${kind}. ${name} posts are ${shape}`;
 if(Math.abs(photoRatio-frame)/frame<.01)return `${intro}, so it fits exactly and nothing is cropped.`;
 const wider=photoRatio>frame,trimmed=wider?'the left and right sides':'the top and bottom',bars=wider?'above and below':'on the left and right';
 return fit==='cover'?`${intro}, so Fill & crop trims ${trimmed}. Choose Fit whole photo to keep all of it, with bars ${bars}.`:`${intro}, so the whole photo is kept with bars ${bars}. Choose Fill & crop to fill the post instead.`;
}
