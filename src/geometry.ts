export type Shape = '3:4'|'4:5'|'1:1'|'1.91:1';
export const ratios: Record<Shape,number> = {'3:4':3/4,'4:5':4/5,'1:1':1,'1.91:1':1.91};
export function placement(sw:number,sh:number,w:number,h:number,fit:'cover'|'contain',border:number,x=50,y=50){
 const innerH=h*(1-2*border); const scale=fit==='contain'?Math.min(w/sw,innerH/sh):Math.max(w/sw,innerH/sh);
 const dw=sw*scale,dh=sh*scale;
 return {x:(w-dw)*x/100,y:h*border+(innerH-dh)*y/100,w:dw,h:dh,clipY:h*border,clipH:innerH};
}
export function nativeOutputWidth(width:number,height:number,ratio:number,fit:'cover'|'contain',border:number,rotation=0,straighten=0){const [w,h]=rotation%180?[height,width]:[width,height];const framed=h*ratio/(1-2*border);const zoom=1+Math.abs(Math.sin(straighten*Math.PI/180))*.7;return Math.max(1,Math.round((fit==='contain'?Math.max(w,framed):Math.min(w,framed))/zoom));}
