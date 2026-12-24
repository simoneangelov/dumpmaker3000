import {useRef,useState} from 'react';
import {Check,Plus,X} from 'lucide-react';
import {type Dump,type Library,type Photo} from './db';
import {DragGhost,Thumb,useFullScreen,usePhotoDrag} from './photoDrag';
import {buzz,inDump,leftOutNote,moveToWaiting,takenBy,takeOut,addToDump,LOCKED_PHOTO} from './model';
import {orderPhotos,type PhotoOrder} from './photoOrder';

type Props={lib:Library;dump:Dump;to:'lineup'|'bench';photoOrder:PhotoOrder;setPhotoOrder:(o:PhotoOrder)=>void;update:(fn:(d:Dump)=>Dump)=>void;notify:(s:string)=>void;close:()=>void;fromPhone:()=>void};

/** Full-screen picker laid out like ordering mode. Left: All photos. Right: the dump pool (or the maybe pile), updated as photos are added. The posting order is only filled in ordering mode. */
export function AddPhotos({lib,dump,to,photoOrder,setPhotoOrder,update,notify,close,fromPhone}:Props){
 const [flash,setFlash]=useState('');
 // Photos added here from the maybe pile go back there if they are taken out again.
 const wereMaybes=useRef(new Set<string>());
 const maybe=to==='bench',bench=dump.bench||[];
 const photo=(id:string)=>lib.photos.find(p=>p.id===id);
 const present=(ids:string[])=>ids.map(photo).filter((p):p is Photo=>!!p&&!p.profileOnly);
 const placedAt=new Map(dump.slides.filter(s=>photo(s.photoId)).map((s,i)=>[s.photoId,i]));
 const members=present(maybe?bench:[...dump.slides.map(s=>s.photoId),...(dump.pool||[])]);
 const added=(id:string)=>maybe?bench.includes(id):inDump(dump,id);
 const bank=orderPhotos(lib.photos.filter(p=>!p.profileOnly&&!(maybe&&inDump(dump,p.id))),photoOrder);
 const owner=(id:string)=>added(id)?undefined:takenBy(lib.dumps,id,dump.id);
 const taken=bank.filter(p=>owner(p.id)),free=bank.filter(p=>!owner(p.id));
 useFullScreen(close);

 const show=(id:string)=>{document.querySelector(`[data-photo-id="${id}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'});setFlash(id);setTimeout(()=>setFlash(f=>f===id?'':f),900)};
 function add(id:string){
  if(!maybe&&bench.includes(id))wereMaybes.current.add(id);
  update(d=>maybe?{...d,bench:[...(d.bench||[]).filter(x=>x!==id),id]}:addToDump(d,[id]));
  buzz();requestAnimationFrame(()=>show(id));
 }
 function remove(id:string){
  if(!maybe&&dump.slides.find(s=>s.photoId===id)?.locked){notify(LOCKED_PHOTO);return}
  const back=!maybe&&wereMaybes.current.delete(id);
  update(d=>back?moveToWaiting(d,id,'maybe'):takeOut(d,id));buzz();
 }
 const {drag,target,hold,tapped}=usePhotoDrag((d,t)=>{
  const id=d.photo.id;
  if(t.zone==='bank'){if(added(id))remove(id)}
  else if(!added(id))add(id);
 });
 const zone=maybe?'maybe':'pool',title=maybe?'Maybe pile':'Dump pool',place=maybe?'the maybe pile':'the dump pool';
 const tile=(p:Photo)=>{const isIn=added(p.id);return <button key={p.id} className={'ordering-pile-tile'+(isIn?' placed':'')+(drag?.photo.id===p.id?' lifted':'')} aria-label={isIn?`${p.name} is in ${place}`:`Add ${p.name} to ${place}`} onPointerDown={e=>{hold(e,p,'bank')}} onClick={()=>{if(!tapped())return;if(isIn)show(p.id);else add(p.id)}}><Thumb photo={p}/>{isIn&&<span className="ordering-placed-badge"><Check size={11}/></span>}</button>};
 const takenTile=(p:Photo)=>{const d=owner(p.id)!;return <button key={p.id} className="ordering-pile-tile taken" aria-label={`${p.name} is already in ${d.name}`} onClick={()=>notify(leftOutNote([d]))}><Thumb photo={p}/></button>};
 const row=(p:Photo)=><li key={p.id} data-photo-id={p.id} className={'ordering-item'+(drag?.photo.id===p.id?' lifted':'')+(flash===p.id?' flash':'')} onPointerDown={e=>hold(e,p,zone)}><div className="ordering-photo add-row-photo"><Thumb photo={p}/></div>{!maybe&&placedAt.has(p.id)&&<small className="add-row-note">Number {placedAt.get(p.id)!+1} in the posting order</small>}<button className="ordering-send-back" aria-label={`Take ${p.name} out of ${place}`} onClick={()=>remove(p.id)}><X size={15}/></button></li>;
 const ready=(z:string)=>target?.zone===z&&!(z==='bank'&&drag&&!added(drag.photo.id))?' drop-ready':'';
 const empty=<p className="ordering-empty">{bank.length?'Tap a photo on the left to add it, or drag it here.':'Tap From phone to add your first photos.'}</p>;
 return <div className={'ordering-mode'+(drag?' dragging':'')} role="dialog" aria-modal="true" aria-label={`Add photos to ${place}`} onContextMenu={e=>e.preventDefault()}>
  <header className="ordering-header"><div><h2>Add photos</h2><p>Tap a photo to add it to {place}, or hold and drag it across.</p></div><button className="primary" onClick={close}>Done</button></header>
  <label className="add-order">Photo order<select aria-label="Photo order" value={photoOrder} onChange={e=>setPhotoOrder(e.target.value as PhotoOrder)}><option value="oldest">Oldest to newest</option><option value="newest">Newest to oldest</option><option value="selection">Selection order</option></select></label>
  <div className="ordering-columns">
   <div className="ordering-left">
    <section className={'ordering-pile ordering-pool'+ready('bank')} data-zone="bank" aria-label="All photos">
     <h3>All photos <small>{bank.length}</small></h3>
     <div className="ordering-scroll">
      {free.length?<div className="ordering-pile-grid">{free.map(tile)}</div>:<p className="ordering-empty">{bank.length?'No photos left to add.':'No photos yet.'}</p>}
      {!!taken.length&&<div className="add-taken"><h4>In another dump <small>{taken.length}</small></h4><div className="ordering-pile-grid">{taken.map(takenTile)}</div></div>}
     </div>
     <button className="secondary ordering-add" onClick={fromPhone}><Plus size={16}/>From phone</button>
    </section>
   </div>
   <section className={'ordering-dump'+ready(zone)} data-zone={zone} aria-label={title}>
    <h3>{title} <small>{members.length}</small></h3>
    <div className="ordering-scroll">{members.length?<ol className="ordering-list">{members.map(row)}</ol>:empty}</div>
   </section>
  </div>
  <DragGhost drag={drag}/>
 </div>;
}
