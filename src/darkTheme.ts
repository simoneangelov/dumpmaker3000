// Builds dark-mode overrides from the light stylesheets at build time, so new
// styles get a dark version automatically. Every color is mapped in OKLCH:
// lightness is flipped along a curve tuned for this palette, hue and chroma stay.

export const DARK_SCOPE=':root[data-theme=dark]';

const COLOR_PROPS=/^(color|background|background-color|background-image|border|border-(top|right|bottom|left|block|inline)(-color)?|border-color|outline|outline-color|box-shadow|text-shadow|fill|stroke|caret-color|text-decoration|text-decoration-color|accent-color|column-rule|--.*)$/;
const SHADOW_PROPS=/^(box-shadow|text-shadow)$/;
const COLOR_RE=/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\([^)]*\)|\b(?:white|black)\b/g;

// Light lightness -> dark lightness (OKLCH L). Decreasing, except pure white cards
// end up a step above the page background so surfaces keep their elevation.
const CURVE:[number,number][]=[[0,.97],[.3,.93],[.45,.86],[.6,.75],[.75,.62],[.88,.36],[.94,.28],[.985,.19],[1,.235]];
function mapL(l:number){for(let i=1;i<CURVE.length;i++){const[a,fa]=CURVE[i-1],[b,fb]=CURVE[i];if(l<=b)return fa+(fb-fa)*(l-a)/(b-a)}return CURVE[CURVE.length-1][1]}

type RGBA=[number,number,number,number];
function parse(c:string):RGBA|null{
  if(c==='white')return[255,255,255,1];if(c==='black')return[0,0,0,1];
  if(c[0]==='#'){let h=c.slice(1);if(h.length===3||h.length===4)h=[...h].map(x=>x+x).join('');if(h.length!==6&&h.length!==8)return null;const n=(i:number)=>parseInt(h.slice(i,i+2),16);return[n(0),n(2),n(4),h.length===8?n(6)/255:1]}
  const m=c.match(/^rgba?\(([^)]*)\)$/);if(!m)return null;
  const p=m[1].split(/[\s,/]+/).filter(Boolean).map(v=>v.endsWith('%')?parseFloat(v)/100*255:parseFloat(v));
  if(p.length<3||p.some(Number.isNaN))return null;
  let a=p[3]??1;if(m[1].split(/[\s,/]+/).filter(Boolean)[3]?.endsWith('%'))a=p[3]/255;
  return[p[0],p[1],p[2],a];
}
const lin=(v:number)=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};
const gam=(v:number)=>{v=v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055;return Math.round(Math.min(1,Math.max(0,v))*255)};
function toOklab([r,g,b]:RGBA){r=lin(r);g=lin(g);b=lin(b);
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return[.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.8086757660*s]}
function fromOklab(L:number,A:number,B:number){
  const l=(L+.3963377774*A+.2158037573*B)**3,m=(L-.1055613458*A-.0638541728*B)**3,s=(L-.0894841775*A-1.2914855480*B)**3;
  return[gam(4.0767416621*l-3.3077115913*m+.2309699292*s),gam(-1.2684380046*l+2.6097574011*m-.3413193965*s),gam(-.0041960863*l-.7034186147*m+1.7076147010*s)]}

export function darkColor(c:string):string{
  const p=parse(c.toLowerCase());if(!p)return c;
  const[L,A,B]=toOklab(p);const[r,g,b]=fromOklab(mapL(L),A,B);
  const hex=(n:number)=>n.toString(16).padStart(2,'0');
  return p[3]>=1?`#${hex(r)}${hex(g)}${hex(b)}`:`#${hex(r)}${hex(g)}${hex(b)}${hex(Math.round(p[3]*255))}`;
}

// Shadows and see-through dark scrims stay dark: inverted, they would glow.
function keepDark(c:string,shadow:boolean){const p=parse(c.toLowerCase());return!!p&&p[0]+p[1]+p[2]<180&&(shadow||p[3]<1)}
function darkValue(prop:string,value:string){
  const shadow=SHADOW_PROPS.test(prop);
  return value.replace(COLOR_RE,c=>keepDark(c,shadow)?c:darkColor(c));
}

function splitTop(s:string,sep:string){const out:string[]=[];let depth=0,cur='';for(const ch of s){if(ch==='('||ch==='[')depth++;else if(ch===')'||ch===']')depth--;if(ch===sep&&depth===0){out.push(cur);cur=''}else cur+=ch}out.push(cur);return out}

function scopeSelector(sel:string){return splitTop(sel,',').map(s=>{s=s.trim();if(/^(:root|html)\b/.test(s))return s.replace(/^(:root|html)/,DARK_SCOPE);return`${DARK_SCOPE} ${s}`}).join(',')}

// Returns the dark rules for a minified or ordinary stylesheet. Selectors listed in
// `keep` (illustrations, photo frames) are left alone.
export function darkOverrides(css:string,keep:string[]=[]):string{
  css=css.replace(/\/\*[\s\S]*?\*\//g,'').replace(/@import\s+(url\([^)]*\)|"[^"]*"|'[^']*')[^;]*;/g,'');
  let out='',i=0;
  while(i<css.length){
    const open=css.indexOf('{',i);if(open<0)break;
    const head=css.slice(i,open).replace(/^[\s;]+/,'').trim();
    // find matching close
    let depth=1,j=open+1;for(;j<css.length&&depth;j++){if(css[j]==='{')depth++;else if(css[j]==='}')depth--}
    const body=css.slice(open+1,j-1);i=j;
    if(head.startsWith('@media')||head.startsWith('@supports')){const inner=darkOverrides(body,keep);if(inner)out+=`${head}{${inner}}`;continue}
    if(head.startsWith('@'))continue;
    if(splitTop(head,',').every(s=>keep.includes(s.trim())))continue;
    const decls:string[]=[];
    for(const d of splitTop(body,';')){const k=d.indexOf(':');if(k<0)continue;const prop=d.slice(0,k).trim().toLowerCase(),value=d.slice(k+1).trim();
      if(!COLOR_PROPS.test(prop))continue;
      // Unchanged values (none, inherit, shadows) are repeated too, so they still beat earlier dark rules.
      decls.push(`${prop}:${darkValue(prop,value)}`)}
    if(decls.length)out+=`${scopeSelector(head)}{${decls.join(';')}}`;
  }
  return out;
}
