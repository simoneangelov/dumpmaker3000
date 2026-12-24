import type {Slide,Photo,Dump,Library} from './db';
export type Adjustments={exposure:number;brightness:number;contrast:number;highlights:number;shadows:number;whites:number;blacks:number;warmth:number;tint:number;saturation:number;vibrance:number;fade:number;grain:number;sharpen:number;vignette:number;rotate:number;straighten:number;flipX:boolean;flipY:boolean;match:number;matchMean?:number[]};
export const neutral:Adjustments={exposure:0,brightness:0,contrast:0,highlights:0,shadows:0,whites:0,blacks:0,warmth:0,tint:0,saturation:0,vibrance:0,fade:0,grain:0,sharpen:0,vignette:0,rotate:0,straighten:0,flipX:false,flipY:false,match:0};
export type Stamp={enabled:boolean;date:string;style:'lcd'|'digital'|'film'|'type';color:string;vintage:number;format:'ymd'|'mdy'|'long';time:boolean};
export type Song={id:string;title:string;artist:string;url:string};
export const buzz=()=>{if(localStorage.getItem('dm-haptics')!=='off')navigator.vibrate?.(12)};
export function shuffleUnlocked(slides:Slide[],random=Math.random){const free=slides.filter(s=>!s.locked);for(let i=free.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[free[i],free[j]]=[free[j],free[i]]}let n=0;return slides.map(s=>s.locked?s:free[n++]);}
export function applyOrder(slides:Slide[],order:string){const numbers=order.trim().split(/[\s,;-]+/).map(Number);if(numbers.length!==slides.length||new Set(numbers).size!==slides.length||numbers.some(n=>!Number.isInteger(n)||n<1||n>slides.length))throw new Error(`Enter each number from 1 to ${slides.length} exactly once.`);const next=numbers.map(n=>slides[n-1]);if(slides.some((s,i)=>s.locked&&next[i].id!==s.id))throw new Error('That order moves a locked photo. Unlock it first.');return next;}
export function reorderSlides(slides:Slide[],from:string,to:number){const i=slides.findIndex(s=>s.id===from);if(i<0||slides[i].locked)return slides;const next=[...slides];const [s]=next.splice(i,1);next.splice(to,0,s);return slides.some((s,j)=>s.locked&&next[j]?.id!==s.id)?slides:next;}
export function similar(a:Photo,b:Photo){if(!a.hash||!b.hash||!a.mean||!b.mean)return false;const distance=a.hash.split('').reduce((n,c,i)=>n+(c!==b.hash![i]?1:0),0);return distance<=6&&Math.abs(a.width/a.height-b.width/b.height)<.08&&a.mean.every((v,i)=>Math.abs(v-b.mean![i])<22);}
export function stacks(photos:Photo[]){const result:Photo[][]=[];for(const p of photos){const group=result.find(g=>(p.stack&&g[0].stack===p.stack)||(!p.stack&&!g[0].stack&&similar(g[0],p)));if(group)group.push(p);else result.push([p]);}return result;}
/** A photo is in a dump when it is in the posting order or waiting in its pool. The maybe pile doesn't count. */
export const inDump=(d:Dump,photoId:string)=>d.slides.some(s=>s.photoId===photoId)||(d.pool||[]).includes(photoId);
/** A photo belongs to one dump at a time. The dump that already has this photo, ignoring the dumps in `except`. */
export const takenBy=(dumps:Dump[],photoId:string,...except:(string|undefined)[])=>dumps.find(d=>!except.includes(d.id)&&inDump(d,photoId));
/** "2 photos are already in “Beach”, so they were left out." Empty when nothing was left out. */
export function leftOutNote(taken:Dump[]){if(!taken.length)return '';const names=[...new Set(taken.map(d=>`“${d.name}”`))].join(', ');return taken.length===1?`1 photo is already in ${names}, so it was left out.`:`${taken.length} photos are already in ${names}, so they were left out.`;}
/** The same file picked from the phone twice gets a new photo id, so compare the bytes with photos that are already in a dump. */
export async function takenCopy(lib:Library,file:Blob,...except:(string|undefined)[]){let bytes:Uint8Array|undefined;for(const p of lib.photos){if(p.blob.size!==file.size)continue;const owner=takenBy(lib.dumps,p.id,...except);if(!owner)continue;bytes||=new Uint8Array(await file.arrayBuffer());const other=new Uint8Array(await p.blob.arrayBuffer());if(bytes.every((b,i)=>b===other[i]))return owner;}return undefined;}
/** Photo bank: one stack per dump that has photos here, and the photos that aren't in any dump. A photo in several dumps is in each of their stacks. */
export function groupByDump(photos:Photo[],dumps:Dump[]){return {stacks:dumps.map(dump=>({dump,photos:photos.filter(p=>inDump(dump,p.id))})).filter(s=>s.photos.length),loose:photos.filter(p=>!dumps.some(d=>inDump(d,p.id)))};}
export function normalizeLibrary(lib:Library):Library{return {...lib,dumps:lib.dumps.map(d=>({...d,bench:d.bench||[],pool:d.pool||[],versions:d.versions||[],songs:d.songs||[]}))};}
export function cleanReferences(lib:Library,ids:string[]):Library{const removed=new Set(ids);return {...lib,profile:lib.profile&&removed.has(lib.profile.photoId)?undefined:lib.profile,photos:lib.photos.filter(p=>!removed.has(p.id)),dumps:lib.dumps.map(d=>({...d,bench:(d.bench||[]).filter(id=>!removed.has(id)),pool:(d.pool||[]).filter(id=>!removed.has(id)),benchEdits:Object.fromEntries(Object.entries(d.benchEdits||{}).filter(([id])=>!removed.has(id))),slides:d.slides.filter(s=>!removed.has(s.photoId)),versions:(d.versions||[]).map(v=>({...v,slides:v.slides.filter(s=>!removed.has(s.photoId))}))}))};}
const lockedShifted=(before:Slide[],after:Slide[])=>before.some((s,i)=>s.locked&&after[i]?.id!==s.id);
/** Where an unplaced photo of a dump waits: the dump pool (meant for the dump) or the maybe pile. Placed photos live in `slides`, the posting order. */
export type Waiting='pool'|'maybe';
const listKey=(w:Waiting)=>w==='pool'?'pool':'bench';
/** Ordering mode: put a waiting photo into the posting order at `index`, reusing any edits it had. Returns null if a locked photo would shift. */
export function placeInPost(d:Dump,photoId:string,index:number,fresh:Slide):Dump|null{if(d.slides.some(s=>s.photoId===photoId))return d;const slides=[...d.slides];slides.splice(Math.max(0,Math.min(index,slides.length)),0,{...(d.benchEdits?.[photoId]||fresh),locked:undefined});if(lockedShifted(d.slides,slides))return null;const {[photoId]:_,...benchEdits}=d.benchEdits||{};return {...d,slides,pool:(d.pool||[]).filter(id=>id!==photoId),bench:(d.bench||[]).filter(id=>id!==photoId),benchEdits};}
/** Move a photo to the top of the pool or maybe pile. If it was in the posting order it comes out, keeping its edits. */
export function moveToWaiting(d:Dump,photoId:string,to:Waiting):Dump{const slide=d.slides.find(s=>s.photoId===photoId);const base={...d,pool:(d.pool||[]).filter(id=>id!==photoId),bench:(d.bench||[]).filter(id=>id!==photoId)};if(!slide&&!(d.pool||[]).includes(photoId)&&!(d.bench||[]).includes(photoId))return d;const next={...base,slides:d.slides.filter(s=>s.photoId!==photoId),benchEdits:slide?{...d.benchEdits,[photoId]:slide}:d.benchEdits};next[listKey(to)]=[photoId,...next[listKey(to)]];return next;}
/** Instagram's limit for one post, so the posting order stops here. The dump itself has no limit. */
export const POST_LIMIT=20;
export const dumpSize=(d:Dump)=>d.slides.length+(d.pool||[]).length;
/** Add photos to a dump. They wait in the dump pool, in no order, until ordering mode puts them in the posting order. */
export function addToDump(d:Dump,photoIds:string[]):Dump{const pool=[...new Set([...(d.pool||[]),...photoIds])].filter(id=>!d.slides.some(s=>s.photoId===id));return {...d,pool,bench:(d.bench||[]).filter(id=>!photoIds.includes(id))};}
/** Switch to a saved posting order. Photos it doesn't use wait in the pool, keeping their edits. */
export function restoreOrder(d:Dump,slides:Slide[],shape:Dump['shape']):Dump{const used=new Set(slides.map(s=>s.photoId)),out=d.slides.filter(s=>!used.has(s.photoId));return {...d,slides,shape,pool:[...out.map(s=>s.photoId),...(d.pool||[]).filter(id=>!used.has(id))],bench:(d.bench||[]).filter(id=>!used.has(id)),benchEdits:{...d.benchEdits,...Object.fromEntries(out.map(s=>[s.photoId,s]))}};}
type Fresh=(photoId:string)=>Slide;
/** What the editor opens. The key is a slide id in the posting order, or a photo id in the dump pool. */
export function editableSlide(d:Dump,key:string,fresh:Fresh):Slide|undefined{return d.slides.find(s=>s.id===key)||((d.pool||[]).includes(key)?d.benchEdits?.[key]||fresh(key):undefined);}
/** Edits made in the pool wait in `benchEdits`, so they come along when the photo is placed. */
export function patchEdit(d:Dump,key:string,patch:Partial<Slide>,fresh:Fresh):Dump{if(d.slides.some(s=>s.id===key))return {...d,slides:d.slides.map(s=>s.id===key?{...s,...patch}:s)};const slide=editableSlide(d,key,fresh);return slide?{...d,benchEdits:{...d.benchEdits,[key]:{...slide,...patch}}}:d;}
/** Copy one photo's look to every photo in the dump, placed or not. */
export function copyLook(d:Dump,{fit,border,color,background,adjust,stamp}:Slide,fresh:Fresh):Dump{const look=(s:Slide):Slide=>({...s,fit,border,color,background,adjust:adjust&&structuredClone(adjust),stamp:stamp&&structuredClone(stamp)});return {...d,slides:d.slides.map(look),benchEdits:{...d.benchEdits,...Object.fromEntries((d.pool||[]).map(id=>[id,look(d.benchEdits?.[id]||fresh(id))]))}};}
/** Swap the photo behind an edit for another one, keeping the edit. */
export function replacePhoto(d:Dump,key:string,photoId:string):Dump{if(d.slides.some(s=>s.id===key))return {...d,slides:d.slides.map(s=>s.id===key?{...s,photoId}:s)};if(!(d.pool||[]).includes(key))return d;const {[key]:edit,...benchEdits}=d.benchEdits||{};return {...d,pool:d.pool!.map(id=>id===key?photoId:id),benchEdits:edit?{...benchEdits,[photoId]:{...edit,photoId}}:benchEdits};}
export const POST_FULL=`A post holds up to ${POST_LIMIT} photos. Take one out of the posting order first.`;
export const LOCKED_SHIFT='That would shift a locked photo. Unlock it on the dump screen first.';
export const LOCKED_PHOTO='That photo is locked in place. Unlock it on the dump screen first.';
/** Take a photo out of a dump completely, so it is only in the photo bank. Its edits are kept in case it is added back. */
export function takeOut(d:Dump,photoId:string):Dump{const slide=d.slides.find(s=>s.photoId===photoId);const without=(ids?:string[])=>(ids||[]).filter(id=>id!==photoId);return {...d,slides:d.slides.filter(s=>s.photoId!==photoId),pool:without(d.pool),bench:without(d.bench),benchEdits:slide?{...d.benchEdits,[photoId]:slide}:d.benchEdits};}
