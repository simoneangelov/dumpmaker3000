import {useEffect,useState} from 'react';
import {FileWarning,X} from 'lucide-react';
export type ImportFailure={id:string;name:string;size:number;modified:number;reason:string};
const storageKey='dm-import-failures';
export const fileIdentity=(file:File)=>JSON.stringify([file.name,file.size,file.lastModified]);
export function describeFailure(file:File,error:unknown):ImportFailure{
 const name=error instanceof Error?error.name:'';
 const reason=file.size===0?'This file is empty.':name==='QuotaExceededError'?'The browser ran out of storage. Free some space and try again.':name==='NotReadableError'?'The browser could not read this file. Try selecting it again.':'The browser could not open this image. Its format may not be supported, the file may be damaged, or it may be too large to decode. Try a JPEG, PNG or WebP copy.';
 return {id:fileIdentity(file),name:file.name||'Unnamed file',size:file.size,modified:file.lastModified,reason};
}
export function useImportFailures(){
 const [failures,setFailures]=useState<ImportFailure[]>(()=>{try{const raw=JSON.parse(localStorage.getItem(storageKey)||'[]');return Array.isArray(raw)?raw.filter(f=>typeof f.id==='string'&&typeof f.name==='string'&&typeof f.reason==='string'&&Number.isFinite(f.size)).slice(-200):[]}catch{return []}});
 useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify(failures))}catch{/* The report remains available in this session if persistent storage is full. */}},[failures]);
 const report=(failed:ImportFailure[],succeeded:File[])=>setFailures(previous=>{const replaced=new Set([...failed.map(f=>f.id),...succeeded.map(fileIdentity)]);return [...previous.filter(f=>!replaced.has(f.id)),...failed].slice(-200)});
 return {failures,report,dismiss:(id:string)=>setFailures(f=>f.filter(x=>x.id!==id)),clear:()=>setFailures([])};
}
export function ImportReport({failures,dismiss,clear,retry}:{failures:ImportFailure[];dismiss:(id:string)=>void;clear:()=>void;retry:()=>void}){
 if(!failures.length)return null;
 return <details className="import-report" key={failures.map(f=>f.id).join('|')} open><summary><FileWarning size={18}/><span>{failures.length} {failures.length===1?'photo couldn’t':'photos couldn’t'} be added</span></summary><p>These files weren’t added to your library. Match the filenames below to the files on your device.</p><ul>{failures.map(f=><li key={f.id}><div><strong>{f.name}</strong><span>{f.size<1024*1024?`${(f.size/1024).toFixed(0)} KB`:`${(f.size/1024/1024).toFixed(1)} MB`}{f.modified?` · Modified ${new Date(f.modified).toLocaleDateString()}`:''}</span><p>{f.reason}</p></div><button aria-label={`Dismiss import error for ${f.name}`} onClick={()=>dismiss(f.id)}><X size={17}/></button></li>)}</ul><div className="button-row"><button className="secondary" onClick={retry}>Choose files to retry</button><button onClick={clear}>Dismiss all</button></div><small>No usable preview could be generated. This recent-error list stays on this device until you dismiss it or successfully re-import the same file.</small></details>;
}
