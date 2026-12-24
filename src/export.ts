import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate';
import exifr from 'exifr';
import {ratios,nativeOutputWidth,canvasWidth} from './geometry';
import {exifForEdit,insertExif} from './exif';
import {validateExtras} from './validate';
import {normalizeLibrary,POST_LIMIT} from './model';
import {enrichLibrary, type Library,type Photo,type Slide,type Dump} from './db';
import {renderPhoto,pristine} from './render';
export {renderPhoto} from './render';
export const toBlob=(canvas:HTMLCanvasElement,quality=.98)=>new Promise<Blob>((res,rej)=>canvas.toBlob(b=>b?res(b):rej(new Error('Image export failed')),'image/jpeg',quality));
export function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
export type ExportQuality='instagram'|'maximum'|'originals';
/** Photos from phones often use colors outside sRGB. Editing those in an sRGB canvas would dull them. */
async function hasWideColor(blob:Blob){try{const icc=await exifr.parse(blob,{tiff:false,xmp:false,icc:true});return /P3|2020|Adobe RGB|ProPhoto/i.test(icc?.ProfileDescription||'')}catch{return false}}
async function renderEdited(photo:Photo,slide:Slide,dump:Dump,width:number,maximum:boolean){
 const canvas=await renderPhoto(photo,slide,dump,width,false,maximum&&await hasWideColor(photo.blob)?'display-p3':'srgb');
 const size=[canvas.width,canvas.height] as const,blob=await toBlob(canvas,maximum?1:.98);canvas.width=canvas.height=1;
 const exif=exifForEdit(new Uint8Array(await photo.blob.arrayBuffer()),...size);
 return exif?insertExif(new Uint8Array(await blob.arrayBuffer()),exif):blob;
}
/** `reduced` lists files that had to be made smaller than full resolution for this browser. */
export async function exportDump(lib:Library,dump:Dump,quality:ExportQuality='instagram'){
 const files:File[]=[],reduced:string[]=[];
 for(const [i,s] of dump.slides.entries()){
  const p=lib.photos.find(p=>p.id===s.photoId)!,stem=`${String(i+1).padStart(2,'0')}-${dump.name.replace(/[^a-z0-9]/gi,'-')}`;
  if(quality==='originals'||(quality==='maximum'&&pristine(p,s,dump))){files.push(new File([p.blob],stem+'.'+(p.name.split('.').pop()||'jpg'),{type:p.blob.type}));continue}
  const maximum=quality==='maximum',ratio=ratios[dump.shape],full=maximum?nativeOutputWidth(p.width,p.height,ratio,s.fit,s.border,s.adjust?.rotate,s.adjust?.straighten):1080;
  let width=canvasWidth(full,ratio),data:Blob|Uint8Array<ArrayBuffer>|undefined;
  // A phone can run out of memory on a big photo. Try smaller sizes, so one photo can't stop the whole export.
  while(!data)try{data=await renderEdited(p,s,dump,width,maximum)}catch(e){if(width<=1080)throw e;width=Math.max(1080,Math.round(width*.7))}
  const name=stem+'.jpg';if(width<full)reduced.push(name);files.push(new File([data],name,{type:'image/jpeg'}));
 }
 return {files,reduced};
}
export async function zipFiles(files:File[],name:string,folder?:string){const entries:Record<string,Uint8Array>={};for(const f of files)entries[(folder?folder+'/':'')+f.name]=new Uint8Array(await f.arrayBuffer());download(new Blob([zipSync(entries,{level:0}) as Uint8Array<ArrayBuffer>],{type:'application/zip'}),name);}
export async function backup(lib:Library){const entries:Record<string,Uint8Array>={};for(const p of lib.photos){entries[`photos/${p.id}`]=new Uint8Array(await p.blob.arrayBuffer());entries[`thumbs/${p.id}`]=new Uint8Array(await p.thumb.arrayBuffer());}entries['library.json']=strToU8(JSON.stringify({version:2,profile:lib.profile,dumps:lib.dumps,photos:lib.photos.map(({blob,thumb,...p})=>({...p,type:blob.type}))}));download(new Blob([zipSync(entries,{level:0}) as Uint8Array<ArrayBuffer>],{type:'application/zip'}),'dumpmaker-backup.zip');}
export async function restore(file:File):Promise<Library>{
 if(file.size>600_000_000)throw new Error('This backup is too large for a safe browser restore.');let totalSize=0;const entries=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{totalSize+=entry.originalSize;if(totalSize>1_000_000_000)throw new Error('Expanded backup is too large.');return true;}});if(Object.values(entries).reduce((n,v)=>n+v.byteLength,0)>1_000_000_000)throw new Error('Backup is too large to restore safely in this browser.');if(!entries['library.json'])throw new Error('Choose a Dump Maker backup ZIP.');
 const raw=JSON.parse(strFromU8(entries['library.json']));if(![1,2].includes(raw.version)||!Array.isArray(raw.photos)||!Array.isArray(raw.dumps))throw new Error('Unsupported backup.');
 const photos:Photo[]=raw.photos.map((p:any)=>{if(typeof p.id!=='string'||typeof p.name!=='string'||!Number.isFinite(p.width)||p.width<=0||!Number.isFinite(p.height)||p.height<=0||!entries[`photos/${p.id}`]||!entries[`thumbs/${p.id}`])throw new Error('Incomplete backup.');return {...p,blob:new Blob([entries[`photos/${p.id}`] as Uint8Array<ArrayBuffer>],{type:p.type}),thumb:new Blob([entries[`thumbs/${p.id}`] as Uint8Array<ArrayBuffer>],{type:'image/jpeg'})};});
 const ids=new Set(photos.map(p=>p.id));for(const d of raw.dumps){if(typeof d.id!=='string'||typeof d.name!=='string'||typeof d.caption!=='string'||!(d.shape in ratios)||!Array.isArray(d.slides)||d.slides.length>POST_LIMIT)throw new Error('Invalid dump in backup.');for(const s of d.slides){if(!ids.has(s.photoId)||typeof s.id!=='string'||!['cover','contain'].includes(s.fit)||!Number.isFinite(s.border)||s.border<0||s.border>.3||!Number.isFinite(s.x)||s.x<0||s.x>100||!Number.isFinite(s.y)||s.y<0||s.y>100||!/^#[0-9a-f]{6}$/i.test(s.color))throw new Error('Invalid photo settings in backup.');}}
 validateExtras(raw);return enrichLibrary(normalizeLibrary({photos,dumps:raw.dumps,profile:raw.profile}));
}
export async function contactSheet(lib:Library,dump:Dump){const cols=Math.min(4,dump.slides.length),w=300,pad=22,h=400;const canvas=document.createElement('canvas');canvas.width=cols*w+pad*2;canvas.height=Math.ceil(dump.slides.length/cols)*(h+44)+110;const ctx=canvas.getContext('2d')!;ctx.fillStyle='#f6f7f9';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#202329';ctx.font='bold 28px sans-serif';ctx.fillText(dump.name,22,45);ctx.font='14px sans-serif';ctx.fillText('DUMP MAKER 3000 · What makes the cut?',22,72);for(const [i,s] of dump.slides.entries()){const c=await renderPhoto(lib.photos.find(p=>p.id===s.photoId)!,s,dump,280);const x=pad+(i%cols)*w,y=100+Math.floor(i/cols)*(h+44);ctx.drawImage(c,x,y,280,280/ratios[dump.shape]);ctx.fillText(String(i+1).padStart(2,'0'),x,y+h+22);}return new File([await toBlob(canvas)],'dump-feedback.jpg',{type:'image/jpeg'});}

export async function saveToFolder(files:File[],name:string){const picker=(window as any).showDirectoryPicker;if(!picker)throw new Error('Folder saving is not available in this browser. Download a ZIP instead.');const root=await picker({mode:'readwrite'});const folder=await root.getDirectoryHandle(name.replace(/[^a-z0-9_-]/gi,'-')+'-'+Date.now(),{create:true});for(const file of files){const handle=await folder.getFileHandle(file.name,{create:true});const stream=await handle.createWritable();await stream.write(file);await stream.close();}}
