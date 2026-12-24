import {useRef,useState} from 'react';
import {Check,Plus,X} from 'lucide-react';
import {newSlide,type Dump,type Library,type Photo} from './db';
import {PostList} from './PostList';
import {DragGhost,Thumb,useFullScreen,usePhotoDrag} from './photoDrag';
import {buzz,inDump,leftOutNote,moveToWaiting,placeInPost,reorderSlides,takenBy,takeOut,addToDump,overflowNote,dumpSize,POST_LIMIT,POST_FULL,LOCKED_SHIFT,LOCKED_PHOTO} from './model';
import {orderPhotos,type PhotoOrder} from './photoOrder';

type Props={lib:Library;dump:Dump;to:'lineup'|'bench';photoOrder:PhotoOrder;setPhotoOrder:(o:PhotoOrder)=>void;update:(fn:(d:Dump)=>Dump)=>void;notify:(s:string)=>void;close:()=>void;fromPhone:()=>void};

/** Full-screen picker laid out like ordering mode. Left: the whole photo bank. Right: what is in the dump (or its maybe pile), updated as photos are added. */
export function AddPhotos({lib,dump,to,photoOrder,setPhotoOrder,update,notify,close,fromPhone}:Props){
 const [flash,setFlash]=useState('');
 // Photos added here from the maybe pile go back there if they are taken out again.
 const wereMaybes=useRef(new Set<string>());
 const maybe=to==='bench',bench=dump.bench||[];
 const photo=(id:string)=>lib.photos.find(p=>p.id===id);
 const present=(ids:string[])=>ids.map(photo).filter((p):p is Photo=>!!p&&!p.profileOnly);
 const placedAt=new Map(dump.slides.filter(s=>photo(s.photoId)).map((s,i)=>[s.photoId,i]));
 const unplaced=present(dump.pool||[]),maybes=present(bench);
 const added=(id:string)=>maybe?bench.includes(id):inDump(dump,id);
 const bank=orderPhotos(lib.photos.filter(p=>!p.profileOnly&&!(maybe&&inDump(dump,p.id))),photoOrder);
 const owner=(id:string)=>added(id)?undefined:takenBy(lib.dumps,id,dump.id);
 const taken=bank.filter(p=>owner(p.id)),free=bank.filter(p=>!owner(p.id));
 useFullScreen(close);

 const show=(id:string)=>{document.querySelector(`[data-photo-id="${id}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'});setFlash(id);setTimeout(()=>setFlash(f=>f===id?'':f),900)};
 function add(id:string,index=dump.slides.length){
  if(maybe){update(d=>({...d,bench:[...(d.bench||[]).filter(x=>x!==id),id]}))}
  else{
   const full=dump.slides.length>=POST_LIMIT;
   if(full&&inDump(dump,id)){notify(POST_FULL);return}
   const next=full?addToDump(dump,[id],newSlide):placeInPost(dump,id,index,newSlide(id));
   if(!next){notify(LOCKED_SHIFT);return}
   // Say it once, when the first photo goes past the limit. The heading on the right explains the rest.
   if(full&&!unplaced.length)notify(overflowNote(dump,1));
   if(bench.includes(id))wereMaybes.current.add(id);
   update(()=>next);
  }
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
  else if(t.zone==='maybe'){if(!added(id))add(id)}
  else if(!d.slideId)add(id,t.index);
  else{const next=reorderSlides(dump.slides,d.slideId,t.index!);if(next===dump.slides)notify(LOCKED_SHIFT);else{update(x=>({...x,slides:next}));buzz()}}
 });
 const place=maybe?'the maybe pile':'the dump';
 const tile=(p:Photo)=>{const isIn=added(p.id),at=maybe?undefined:placedAt.get(p.id),slide=at===undefined?undefined:dump.slides.find(s=>s.photoId===p.id);return <button key={p.id} className={'ordering-pile-tile'+(isIn?' placed':'')+(drag?.photo.id===p.id?' lifted':'')} aria-label={isIn?`${p.name} is in ${place}`:`Add ${p.name} to ${place}`} onPointerDown={e=>{if(!slide?.locked)hold(e,p,'bank',slide?.id)}} onClick={()=>{if(!tapped())return;if(isIn)show(p.id);else add(p.id)}}><Thumb photo={p}/>{isIn&&<span className="ordering-placed-badge">{at===undefined?<Check size={11}/>:at+1}</span>}</button>};
 const takenTile=(p:Photo)=>{const d=owner(p.id)!;return <button key={p.id} className="ordering-pile-tile taken" aria-label={`${p.name} is already in ${d.name}`} onClick={()=>notify(leftOutNote([d]))}><Thumb photo={p}/></button>};
 const row=(p:Photo,from:string)=><li key={p.id} data-photo-id={p.id} className={'ordering-item'+(drag?.photo.id===p.id?' lifted':'')+(flash===p.id?' flash':'')} onPointerDown={e=>hold(e,p,from)}><div className="ordering-photo add-row-photo"><Thumb photo={p}/></div><button className="ordering-send-back" aria-label={`Take ${p.name} out of ${place}`} onClick={()=>remove(p.id)}><X size={15}/></button></li>;
 const ready=(z:string)=>target?.zone===z&&!(z==='bank'&&drag&&!added(drag.photo.id))?' drop-ready':'';
 const empty=<p className="ordering-empty">{bank.length?'Tap a photo on the left to add it, or drag it here.':'Tap From phone to add your first photos.'}</p>;
 return <div className={'ordering-mode'+(drag?' dragging':'')} role="dialog" aria-modal="true" aria-label={`Add photos to ${place}`} onContextMenu={e=>e.preventDefault()}>
  <header className="ordering-header"><div><h2>Add photos</h2><p>Tap a photo to add it to {place}, or hold and drag it across.</p></div><button className="primary" onClick={close}>Done</button></header>
  <label className="add-order">Photo order<select aria-label="Photo order" value={photoOrder} onChange={e=>setPhotoOrder(e.target.value as PhotoOrder)}><option value="oldest">Oldest to newest</option><option value="newest">Newest to oldest</option><option value="selection">Selection order</option></select></label>
  <div className="ordering-columns">
   <div className="ordering-left">
    <section className={'ordering-pile ordering-pool'+ready('bank')} data-zone="bank" aria-label="Photo pool">
     <h3>Photo pool <small>{bank.length}</small></h3>
     <div className="ordering-scroll">
      {free.length?<div className="ordering-pile-grid">{free.map(tile)}</div>:<p className="ordering-empty">{bank.length?'No photos left to add.':'No photos yet.'}</p>}
      {!!taken.length&&<div className="add-taken"><h4>In another dump <small>{taken.length}</small></h4><div className="ordering-pile-grid">{taken.map(takenTile)}</div></div>}
     </div>
     <button className="secondary ordering-add" onClick={fromPhone}><Plus size={16}/>From phone</button>
    </section>
   </div>
   {maybe?<section className={'ordering-dump'+ready('maybe')} data-zone="maybe" aria-label="Maybe pile">
    <h3>Maybe pile <small>{maybes.length}</small></h3>
    <div className="ordering-scroll">{maybes.length?<ol className="ordering-list">{maybes.map(p=>row(p,'maybe'))}</ol>:empty}</div>
   </section>
   :<section className={'ordering-dump'+ready('post')} data-zone="post" aria-label="In this dump">
    <h3>In this dump <small>{dumpSize(dump)}</small></h3>
    <div className="ordering-scroll">
     {!!placedAt.size&&<h4>Posting order <small>{dump.slides.length}/{POST_LIMIT}</small></h4>}
     {!!placedAt.size&&<PostList dump={dump} photos={lib.photos} drag={drag} target={target} flash={flash} hold={hold} takeOut={remove} takeOutLabel={n=>`Take photo ${n} out of the dump`} icon={<X size={15}/>}/>}
     {!!unplaced.length&&<div className="add-unplaced"><h4>Extras, not in the post <small>{unplaced.length}</small></h4><ol className="ordering-list">{unplaced.map(p=>row(p,'unplaced'))}</ol></div>}
     {!placedAt.size&&!unplaced.length&&empty}
    </div>
   </section>}
  </div>
  <DragGhost drag={drag}/>
 </div>;
}
