import {useState,type CSSProperties} from 'react';
import {Plus} from 'lucide-react';
import {newSlide,type Dump,type Library,type Photo} from './db';
import {ratios} from './geometry';
import {PostList} from './PostList';
import {DragGhost,Thumb,useFullScreen,usePhotoDrag} from './photoDrag';
import {buzz,moveToPool,placeInPost,reorderSlides,POST_LIMIT,POST_FULL,LOCKED_SHIFT,LOCKED_PHOTO} from './model';

type Props={lib:Library;dump:Dump;update:(fn:(d:Dump)=>Dump)=>void;notify:(s:string)=>void;close:()=>void;addPhotos:()=>void;edit:(key:string)=>void};

/** Full-screen ordering view. Left: the dump pool (every photo meant for this dump, in no order). Right: the posting order, called Staging on screen. */
export function OrderingMode({lib,dump,update,notify,close,addPhotos,edit}:Props){
 const [flash,setFlash]=useState('');
 const photo=(id:string)=>lib.photos.find(p=>p.id===id);
 const slides=dump.slides.filter(s=>photo(s.photoId));
 const placedAt=new Map(slides.map((s,i)=>[s.photoId,i]));
 // The pool holds placed photos and waiting ones, in library order so it reads as unordered.
 const poolIds=new Set([...(dump.pool||[]),...slides.map(s=>s.photoId)]);
 const pool=lib.photos.filter(p=>poolIds.has(p.id)&&!p.profileOnly);
 useFullScreen(close);

 function place(photoId:string,index:number){
  if(dump.slides.length>=POST_LIMIT){notify(POST_FULL);return}
  const next=placeInPost(dump,photoId,index,newSlide(photoId));
  if(!next){notify(LOCKED_SHIFT);return}
  update(()=>next);buzz();
 }
 function unplace(photoId:string){if(dump.slides.find(s=>s.photoId===photoId)?.locked){notify(LOCKED_PHOTO);return}update(d=>moveToPool(d,photoId));buzz()}
 function move(slideId:string,to:number){const next=reorderSlides(dump.slides,slideId,to);if(next===dump.slides){notify(LOCKED_SHIFT);return}update(d=>({...d,slides:next}));buzz()}
 function toggleLock(slideId:string){update(d=>({...d,slides:d.slides.map(s=>s.id===slideId?{...s,locked:!s.locked}:s)}));buzz()}
 const {drag,target,hold,tapped}=usePhotoDrag((d,t)=>{
  if(t.zone!=='post')unplace(d.photo.id);
  else if(!d.slideId)place(d.photo.id,t.index!);
  else move(d.slideId,t.index!);
 });
 const showInPost=(id:string)=>{document.querySelector(`[data-photo-id="${id}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'});setFlash(id);setTimeout(()=>setFlash(f=>f===id?'':f),900)};
 const tile=(p:Photo)=>{const at=placedAt.get(p.id),slide=at===undefined?undefined:slides[at];return <button key={p.id} className={'ordering-pile-tile'+(slide?' placed':'')+(drag?.photo.id===p.id?' lifted':'')} aria-label={slide?`${p.name} is number ${at!+1} in Staging`:`Add ${p.name} to the end of Staging`} onPointerDown={e=>{if(!slide?.locked)hold(e,p,'pool',slide?.id)}} style={{aspectRatio:String(ratios[dump.shape]),'--pos':slide?`${slide.x}% ${slide.y}%`:undefined} as CSSProperties} onClick={()=>{if(!tapped())return;if(slide)showInPost(p.id);else place(p.id,dump.slides.length)}}><Thumb photo={p}/>{slide&&<span className="ordering-placed-badge">{at!+1}</span>}</button>};
 const ready=(z:string)=>target?.zone===z?' drop-ready':'';
 return <div className={'ordering-mode'+(drag?' dragging':'')} role="dialog" aria-modal="true" aria-label="Ordering mode" onContextMenu={e=>e.preventDefault()}>
  <header className="ordering-header"><div><h2>Ordering mode</h2><p>Hold a photo and drag it into Staging, or tap it to add it to the end. In Staging, drag the handle to reorder, lock a photo to keep its place, or tap it to edit.</p></div><button className="primary" onClick={close}>Done</button></header>
  <div className="ordering-columns">
   <div className="ordering-left">
    <section className={'ordering-pile ordering-pool'+ready('pool')} data-zone="pool" aria-label="Dump pool">
     <h3>Dump pool <small>{pool.length}</small></h3>
     <div className="ordering-scroll">
      {pool.length?<div className="ordering-pile-grid">{pool.map(tile)}</div>:<p className="ordering-empty">No photos in this dump yet.</p>}
      <button className="secondary ordering-add" onClick={addPhotos}><Plus size={16}/>Add photos</button>
     </div>
    </section>
   </div>
   <section className={'ordering-dump'+ready('post')} data-zone="post" aria-label="Staging">
    <h3>Staging <small>{dump.slides.length}/{POST_LIMIT}</small></h3>
    <div className="ordering-scroll">
     {slides.length?<PostList dump={dump} photos={lib.photos} drag={drag} target={target} flash={flash} hold={hold} edit={id=>{if(tapped())edit(id)}} takeOut={unplace} toggleLock={toggleLock} move={move}/>
     :<p className="ordering-empty">Drag photos here in the order you'll post them, or tap one on the left.</p>}
    </div>
   </section>
  </div>
  <DragGhost drag={drag}/>
 </div>;
}
