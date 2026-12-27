import {useState} from 'react';
import {ArrowRight,Check} from 'lucide-react';
import type {Library,Photo} from './db';
import {inDump} from './model';
import type {Match} from './originals';
import {Thumb} from './photoDrag';

type Props={lib:Library;matches:Match[];replace:(pairs:{originalId:string;newId:string}[])=>void;keep:()=>void};
/** Shown after an upload that looks like an edited version of photos already here. Both are saved by now, so closing it keeps both. */
export function ReplaceOriginals({lib,matches,replace,keep}:Props){
 const single=matches.length===1;
 const [chosen,setChosen]=useState<Record<string,string>>({});
 const [on,setOn]=useState<Record<string,boolean>>({});
 const photo=(id:string)=>lib.photos.find(p=>p.id===id);
 const original=(m:Match)=>chosen[m.newId]||m.originalIds[0];
 // Two uploads can come from one original, but only one of them can take its place.
 const claimed=new Set<string>();
 const rows=matches.map(m=>{const id=original(m);const checked=single||((on[m.newId]??m.sure)&&!claimed.has(id));if(checked)claimed.add(id);return {m,id,checked}});
 const picked=rows.filter(r=>r.checked);
 const turn=(m:Match,id:string,value:boolean)=>setOn(o=>({...o,...(value?Object.fromEntries(rows.filter(r=>r.id===id).map(r=>[r.m.newId,false])):{}),[m.newId]:value}));
 const place=(id:string)=>{const d=lib.dumps.find(d=>inDump(d,id));if(!d)return 'In All photos';const at=d.slides.findIndex(s=>s.photoId===id);return at<0?`In “${d.name}”`:`Number ${at+1} in “${d.name}”`};
 const figure=(p:Photo,label:string,note:string)=><figure><div><Thumb photo={p}/></div><figcaption><strong>{label}</strong><small>{note}</small></figcaption></figure>;
 return <><h2>{single?'Replace the original?':'Replace the originals?'}</h2>
  <p>{single?'This looks like an edited version of a photo you already have.':`${matches.length} of these look like edited versions of photos you already have.`} The new one takes the original’s place in your dump, with the same frame and any edits you made here. The original is removed from the app.</p>
  <ul className="replace-list">{rows.map(({m,id,checked})=>{const from=photo(id),to=photo(m.newId);if(!from||!to)return null;return <li key={m.newId} className={checked&&!single?'chosen':''}>
   <div className="replace-pair">{figure(from,'Original',place(id))}<ArrowRight size={20} aria-hidden="true"/>{figure(to,'New',`${to.width} × ${to.height}`)}</div>
   {m.originalIds.length>1&&<div className="replace-others"><small>More than one photo looks like it. Tap the original.</small><div>{m.originalIds.map(o=>{const p=photo(o);return p&&<button key={o} aria-label={`Use ${p.name} as the original`} aria-pressed={o===id} onClick={()=>setChosen(c=>({...c,[m.newId]:o}))}><Thumb photo={p}/></button>})}</div></div>}
   {!single&&<label className="check-label"><input type="checkbox" checked={checked} onChange={e=>turn(m,id,e.target.checked)}/>Replace this one</label>}
  </li>})}</ul>
  <div className="replace-actions"><button className="secondary" onClick={keep}>{single?'Keep both':'Keep all of them'}</button><button className="primary" disabled={!picked.length} onClick={()=>replace(picked.map(r=>({originalId:r.id,newId:r.m.newId})))}><Check size={17}/>{single?'Replace original':`Replace ${picked.length}`}</button></div>
 </>;
}
