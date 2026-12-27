import exifr from 'exifr';
import type {Photo} from './db';
import {likeness,GRAY_SIDE,type Gray} from './match.ts';

/** An uploaded photo, and the photos already here that it may be an edited version of, likeliest first. `sure` is false when it could easily be another one. */
export type Match={newId:string;originalIds:string[];sure:boolean};
/** What the file itself says: taken at the same moment, at another one, or nothing useful. */
export type Clue='same'|'different'|'none';
/** Least likeness to suggest a photo. Pictures alone need a closer match than pictures plus a matching capture time or name. */
const WITH_CLUE=.5,ALONE=.75,ALONE_TURNED=.8;
/** Two candidates this close can't be told apart, such as shots from one burst. */
const CLOSE=.05;
const MOST=4;

/** The camera's own part of a file name. Gallery apps add things like (1), ~2 or _edited to a copy. Names without a long number, like image.jpg, say nothing. */
export function nameStem(name:string){
 let stem=name.toLowerCase().replace(/\.[a-z0-9]+$/,''),before='';
 while(stem!==before){before=stem;stem=stem.replace(/\s*\(\d+\)$|~\d+$|[\s_-]+(edited|edit|enhanced|remastered|copy)$/,'')}
 return /\d{4}/.test(stem)?stem:'';
}
type Moment={second:string;fraction:string};
/** `exact` reads the capture time to the fraction of a second, because the library keeps only minutes. */
export async function clueFor(a:Photo,b:Photo,exact:(p:Photo)=>Promise<Moment|undefined>):Promise<Clue>{
 const named=!!nameStem(a.name)&&nameStem(a.name)===nameStem(b.name);
 if(!a.captured||!b.captured)return named?'same':'none';
 // An editor may stamp its own time on the copy, so with the same name the pictures decide.
 if(a.captured!==b.captured)return named?'none':'different';
 const [x,y]=await Promise.all([exact(a),exact(b)]);
 if(x&&y&&(x.second!==y.second||(x.fraction&&y.fraction&&x.fraction!==y.fraction)))return 'different';
 return 'same';
}
export function pickOriginals(newId:string,scored:{id:string;score:number;clue:Clue}[]):Match|undefined{
 const passed=scored.filter(s=>s.score>=(s.clue==='same'?WITH_CLUE:ALONE)).sort((a,b)=>(b.clue==='same'?1:0)-(a.clue==='same'?1:0)||b.score-a.score);
 if(!passed.length)return undefined;
 const [best,...rest]=passed;
 return {newId,originalIds:passed.slice(0,MOST).map(s=>s.id),sure:best.clue==='same'&&!rest.some(s=>s.score>best.score-CLOSE)};
}

const grays=new WeakMap<Blob,Promise<Gray>>(),moments=new WeakMap<Blob,Promise<Moment|undefined>>();
function grayOf({thumb}:Photo){let g=grays.get(thumb);if(!g)grays.set(thumb,g=readGray(thumb));return g}
async function readGray(blob:Blob):Promise<Gray>{
 const bitmap=await createImageBitmap(blob),k=Math.min(1,GRAY_SIDE/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(bitmap.width*k));canvas.height=Math.max(1,Math.round(bitmap.height*k));
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const {data}=ctx.getImageData(0,0,canvas.width,canvas.height),d=new Float32Array(canvas.width*canvas.height);
 for(let i=0;i<d.length;i++)d[i]=data[i*4]*.299+data[i*4+1]*.587+data[i*4+2]*.114;
 return {w:canvas.width,h:canvas.height,d};
}
function momentOf({blob}:Photo){
 let m=moments.get(blob);
 if(!m)moments.set(blob,m=exifr.parse(blob,{pick:['DateTimeOriginal','SubSecTimeOriginal'],reviveValues:false}).then(e=>e?.DateTimeOriginal?{second:String(e.DateTimeOriginal),fraction:String(e.SubSecTimeOriginal??'').trim()}:undefined).catch(()=>undefined));
 return m;
}
async function sameFile(a:Blob,b:Blob){if(a.size!==b.size)return false;const [x,y]=(await Promise.all([a.arrayBuffer(),b.arrayBuffer()])).map(v=>new Uint8Array(v));return x.every((v,i)=>v===y[i])}
const breathe=()=>new Promise<void>(r=>setTimeout(r));

/** Looks through `library` for the photo each upload was edited from. Runs in short steps so the app stays usable. */
export async function findOriginals(uploads:Photo[],library:Photo[]):Promise<Match[]>{
 const fresh=new Set(uploads.map(p=>p.id)),older=library.filter(p=>!p.profileOnly&&!fresh.has(p.id)),found:Match[]=[];
 let rested=performance.now();const rest=async()=>{if(performance.now()-rested>12){await breathe();rested=performance.now()}};
 uploads:for(const upload of uploads)try{
  const scored:{id:string;score:number;clue:Clue}[]=[];
  const mine=await grayOf(upload);
  for(const p of older){
   await rest();
   const clue=await clueFor(upload,p,momentOf);if(clue==='different')continue;
   if(await sameFile(upload.blob,p.blob))continue uploads; // The very same file: there is nothing to replace.
   try{scored.push({id:p.id,clue,score:likeness(await grayOf(p),mine,clue==='same')})}catch{/* Its preview can't be read, so it can't be compared. */}
  }
  let match=pickOriginals(upload.id,scored);
  // Nothing yet: the photo may have been straightened or turned by an app that also dropped its capture time. Look harder at the nearest few.
  if(!match)for(const s of scored.filter(s=>s.clue==='none').sort((a,b)=>b.score-a.score).slice(0,6)){await rest();const score=likeness(await grayOf(older.find(p=>p.id===s.id)!),mine,true);if(score>=ALONE_TURNED){match=pickOriginals(upload.id,[{...s,score}]);break}}
  if(match)found.push(match);
 }catch{/* Finding an original is a bonus. The upload itself is already saved. */}
 return found;
}
