import {openDB} from 'idb';
import type {Shape} from './geometry';
import type {Adjustments,Stamp,Song} from './model';
import {normalizeLibrary} from './model';
import exifr from 'exifr';
export type Photo={id:string;name:string;blob:Blob;thumb:Blob;width:number;height:number;added:number;modified?:number;captured?:string;hash?:string;mean?:number[];stack?:string;profileOnly?:boolean};
export type Slide={id:string;photoId:string;fit:'cover'|'contain';border:number;color:string;x:number;y:number;locked?:boolean;note?:string;adjust?:Partial<Adjustments>;stamp?:Stamp;background?:'solid'|'blur'};
/** `bench` is the old maybe pile. Only old libraries and backups have it; normalizeLibrary moves it into `pool`. `benchEdits` holds the edits of photos outside the posting order. */
export type Dump={id:string;name:string;caption:string;shape:Shape;slides:Slide[];created:number;bench?:string[];pool?:string[];benchEdits?:Record<string,Slide>;target?:number;notes?:string;versions?:{id:string;name:string;slides:Slide[];shape:Shape}[];songs?:Song[];review?:{id:string;key:string;owner:string;expires:number;slideIds:string[];handled?:string[]}};
export type Library={photos:Photo[];dumps:Dump[];profile?:{photoId:string;top:number;bottom:number}};
export const uuid=()=>crypto.randomUUID();
export const newSlide=(photoId:string):Slide=>({id:uuid(),photoId,fit:'cover',border:0,color:'#ffffff',x:50,y:50});
export const newDump=(name:string):Dump=>({id:uuid(),name,caption:'',shape:'3:4',slides:[],created:Date.now()});
const db=openDB('dumpmaker3000',1,{upgrade(db){db.createObjectStore('library');db.createObjectStore('incoming',{autoIncrement:true});}});
export async function readLibrary():Promise<Library>{return enrichLibrary(normalizeLibrary((await (await db).get('library','main'))||{photos:[],dumps:[]}));}
export async function enrichLibrary(lib:Library):Promise<Library>{const photos=[];for(const p of lib.photos){if(p.hash&&p.mean){photos.push(p);continue}try{const analyzed=await makePhoto(new File([p.blob],p.name,{type:p.blob.type}));photos.push({...p,hash:analyzed.hash,mean:analyzed.mean,captured:p.captured||analyzed.captured})}catch{photos.push(p)}}return {...lib,photos};}
export async function saveLibrary(lib:Library){await (await db).put('library',lib,'main');}
export async function incoming(){const d=await db;const tx=d.transaction('incoming','readonly');const files=await tx.store.getAll();const keys=await tx.store.getAllKeys();await tx.done;return {files:files as File[],keys};}
export async function acknowledgeIncoming(keys:IDBValidKey[]){const tx=(await db).transaction('incoming','readwrite');for(const key of keys)await tx.store.delete(key);await tx.done;}
export async function makePhoto(file:File):Promise<Photo>{
 const bitmap=await createImageBitmap(file);const width=bitmap.width,height=bitmap.height;
 const canvas=document.createElement('canvas');const scale=Math.min(1,600/Math.max(width,height));canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
 canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const thumb=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Could not read photo')),'image/jpeg',.88));
 const small=document.createElement('canvas');small.width=9;small.height=8;const ctx=small.getContext('2d')!;ctx.drawImage(canvas,0,0,9,8);const pixels=ctx.getImageData(0,0,9,8).data;let hash='';const mean=[0,0,0];for(let y=0;y<8;y++)for(let x=0;x<9;x++){const i=(y*9+x)*4;mean.forEach((_,c)=>mean[c]+=pixels[i+c]/72);if(x<8)hash+=(pixels[i]+pixels[i+1]+pixels[i+2])>(pixels[i+4]+pixels[i+5]+pixels[i+6])?'1':'0';}
 let captured:string|undefined;try{const exif=await exifr.parse(file,['DateTimeOriginal']);const date=exif?.DateTimeOriginal;if(date instanceof Date&&!isNaN(+date)){const pad=(n:number)=>String(n).padStart(2,'0');captured=`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;}}catch{}
 return {id:uuid(),name:file.name,blob:file,thumb,width,height,added:Date.now(),modified:file.lastModified,captured,hash,mean};
}
