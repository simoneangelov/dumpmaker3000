import {useState} from 'react';
import {Plus,Undo2} from 'lucide-react';
import {newSlide,type Dump,type Library,type Photo} from './db';
import {PostList} from './PostList';
import {DragGhost,Thumb,useFullScreen,usePhotoDrag} from './photoDrag';
import {buzz,inDump,leftOutNote,moveToWaiting,placeInPost,reorderSlides,takenBy,POST_LIMIT,POST_FULL,LOCKED_SHIFT,LOCKED_PHOTO,type Waiting} from './model';

type Props={lib:Library;dump:Dump;update:(fn:(d:Dump)=>Dump)=>void;notify:(s:string)=>void;close:()=>void;addPhotos:()=>void;edit:(key:string)=>void};

/** Full-screen ordering view. Left: the dump pool (every photo meant for this dump, in no order) with the maybe pile under it. Right: the posting order. */
export function OrderingMode({lib,dump,update,notify,close,addPhotos,edit}:Props){
 const [flash,setFlash]=useState('');
 const photo=(id:string)=>lib.photos.find(p=>p.id===id);
 const slides=dump.slides.filter(s=>photo(s.photoId));
 const placedAt=new Map(slides.map((s,i)=>[s.photoId,i]));
 // The pool holds placed photos and waiting ones, in library order so it reads as unordered.
 const poolIds=new Set([...(dump.pool||[]),...slides.map(s=>s.photoId)]);
 const pool=lib.photos.filter(p=>poolIds.has(p.id)&&!p.profileOnly);
 const maybes=(dump.bench||[]).map(photo).filter((p):p is Photo=>!!p&&!p.profileOnly&&!poolIds.has(p.id));
 useFullScreen(close);

 // A maybe can end up in another dump in the meantime. Then it has to stay out of this one.
 function blocked(photoId:string){const owner=inDump(dump,photoId)?undefined:takenBy(lib.dumps,photoId,dump.id);if(owner)notify(leftOutNote([owner]));return !!owner}
 function place(photoId:string,index:number){
  if(blocked(photoId))return;
  if(dump.slides.length>=POST_LIMIT){notify(POST_FULL);return}
  const next=placeInPost(dump,photoId,index,newSlide(photoId));
  if(!next){notify(LOCKED_SHIFT);return}
  update(()=>next);buzz();
 }
 function wait(photoId:string,to:Waiting){if(to==='pool'&&blocked(photoId))return;if(dump.slides.find(s=>s.photoId===photoId)?.locked){notify(LOCKED_PHOTO);return}update(d=>moveToWaiting(d,photoId,to));buzz()}
 const {drag,target,hold,tapped}=usePhotoDrag((d,t)=>{
  if(t.zone!=='post')wait(d.photo.id,t.zone as Waiting);
  else if(!d.slideId)place(d.photo.id,t.index!);
  else{const next=reorderSlides(dump.slides,d.slideId,t.index!);if(next===dump.slides)notify(LOCKED_SHIFT);else{update(x=>({...x,slides:next}));buzz()}}
 });
 const showInPost=(id:string)=>{document.querySelector(`[data-photo-id="${id}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'});setFlash(id);setTimeout(()=>setFlash(f=>f===id?'':f),900)};
 const tile=(p:Photo,from:Waiting)=>{const at=placedAt.get(p.id),slide=at===undefined?undefined:slides[at];return <button key={p.id} className={'ordering-pile-tile'+(slide?' placed':'')+(drag?.photo.id===p.id?' lifted':'')} aria-label={slide?`${p.name} is number ${at!+1} in the posting order`:`Add ${p.name} to the end of the posting order`} onPointerDown={e=>{if(!slide?.locked)hold(e,p,from,slide?.id)}} onClick={()=>{if(!tapped())return;if(slide)showInPost(p.id);else place(p.id,dump.slides.length)}}><Thumb photo={p}/>{slide&&<span className="ordering-placed-badge">{at!+1}</span>}</button>};
 const ready=(z:string)=>target?.zone===z?' drop-ready':'';
 return <div className={'ordering-mode'+(drag?' dragging':'')} role="dialog" aria-modal="true" aria-label="Ordering mode" onContextMenu={e=>e.preventDefault()}>
  <header className="ordering-header"><div><h2>Ordering mode</h2><p>Hold a photo and drag it into the posting order, or tap it to add it to the end. In the posting order, drag the handle to reorder, or tap a photo to edit it.</p></div><button className="primary" onClick={close}>Done</button></header>
  <div className="ordering-columns">
   <div className="ordering-left">
    <section className={'ordering-pile ordering-pool'+ready('pool')} data-zone="pool" aria-label="Dump pool">
     <h3>Dump pool <small>{pool.length}</small></h3>
     <div className="ordering-scroll">
      {pool.length?<div className="ordering-pile-grid">{pool.map(p=>tile(p,'pool'))}</div>:<p className="ordering-empty">No photos in this dump yet.</p>}
      <button className="secondary ordering-add" onClick={addPhotos}><Plus size={16}/>Add photos</button>
     </div>
    </section>
    <section className={'ordering-pile ordering-maybe'+ready('maybe')} data-zone="maybe" aria-label="Maybe pile">
     <h3>Maybe pile <small>{maybes.length}</small></h3>
     <div className="ordering-scroll">
      {maybes.length?<div className="ordering-pile-grid">{maybes.map(p=>tile(p,'maybe'))}</div>:<p className="ordering-empty">Drag photos here you're not sure about.</p>}
     </div>
    </section>
   </div>
   <section className={'ordering-dump'+ready('post')} data-zone="post" aria-label="Posting order">
    <h3>Posting order <small>{dump.slides.length}/{POST_LIMIT}</small></h3>
    <div className="ordering-scroll">
     {slides.length?<PostList dump={dump} photos={lib.photos} drag={drag} target={target} flash={flash} hold={hold} edit={id=>{if(tapped())edit(id)}} takeOut={id=>wait(id,'pool')} takeOutLabel={n=>`Take photo ${n} out of the posting order`} icon={<Undo2 size={15}/>}/>
     :<p className="ordering-empty">Drag photos here in the order you'll post them, or tap one on the left.</p>}
    </div>
   </section>
  </div>
  <DragGhost drag={drag}/>
 </div>;
}
