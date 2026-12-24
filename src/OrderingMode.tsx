import {useEffect,useRef,useState,type PointerEvent as ReactPointerEvent} from 'react';
import {Lock,Plus,Undo2} from 'lucide-react';
import {newSlide,type Dump,type Library,type Photo} from './db';
import {ratios} from './geometry';
import {PhotoView} from './PhotoView';
import {buzz,leftOutNote,moveToWaiting,placeInPost,reorderSlides,takenBy,inDump,type Waiting} from './model';

type Props={lib:Library;dump:Dump;update:(fn:(d:Dump)=>Dump)=>void;notify:(s:string)=>void;close:()=>void;addPhotos:()=>void};
type Zone=Waiting|'post';
/** What is being dragged: a photo, where it was picked up, and its slide if it is already in the posting order. */
type Drag={photo:Photo;slideId?:string;from:Zone;x:number;y:number;size:number};
type Target={zone:Waiting}|{zone:'post';index:number}|null;
const LIMIT=20,HOLD_MS=220,SLOP=8;
const LOCKED='That would shift a locked photo. Unlock it on the dump screen first.';

export function Thumb({photo}:{photo:Photo}){const [url,setUrl]=useState('');useEffect(()=>{const u=URL.createObjectURL(photo.thumb);setUrl(u);return()=>URL.revokeObjectURL(u)},[photo.thumb]);return url?<img src={url} alt={photo.name} draggable={false}/>:<span className="ordering-thumb-blank"/>}

/** Full-screen ordering view. Left: the photo pool (every photo meant for this dump, in no order) with the maybe pile under it. Right: the posting order. */
export function OrderingMode({lib,dump,update,notify,close,addPhotos}:Props){
 const [drag,setDrag]=useState<Drag|null>(null),[target,setTarget]=useState<Target>(null),[flash,setFlash]=useState('');
 const dragRef=useRef<Drag|null>(null),targetRef=useRef<Target>(null),pending=useRef<{timer:number;x:number;y:number;start:()=>void}|null>(null),suppressClick=useRef(false);
 const photo=(id:string)=>lib.photos.find(p=>p.id===id);
 const slides=dump.slides.filter(s=>photo(s.photoId));
 const placedAt=new Map(slides.map((s,i)=>[s.photoId,i]));
 // The pool holds placed photos and waiting ones, in library order so it reads as unordered.
 const poolIds=new Set([...(dump.pool||[]),...slides.map(s=>s.photoId)]);
 const pool=lib.photos.filter(p=>poolIds.has(p.id)&&!p.profileOnly);
 const maybes=(dump.bench||[]).map(photo).filter((p):p is Photo=>!!p&&!p.profileOnly&&!poolIds.has(p.id));

 useEffect(()=>{const prev=document.body.style.overflow;document.body.style.overflow='hidden';const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};addEventListener('keydown',key);return()=>{document.body.style.overflow=prev;removeEventListener('keydown',key)}},[close]);
 // While a photo is held, stop the page from scrolling under the finger (must be a non-passive listener).
 useEffect(()=>{const stop=(e:TouchEvent)=>{if(dragRef.current)e.preventDefault()};document.addEventListener('touchmove',stop,{passive:false});return()=>document.removeEventListener('touchmove',stop)},[]);

 // A maybe can end up in another dump in the meantime. Then it has to stay out of this one.
 function blocked(photoId:string){const owner=inDump(dump,photoId)?undefined:takenBy(lib.dumps,photoId,dump.id);if(owner)notify(leftOutNote([owner]));return !!owner}
 function place(photoId:string,index:number){
  if(blocked(photoId))return;
  if(dump.slides.length>=LIMIT){notify('A post holds up to 20 photos. Take one out of the posting order first.');return}
  const next=placeInPost(dump,photoId,index,newSlide(photoId));
  if(!next){notify(LOCKED);return}
  update(()=>next);buzz();
 }
 function wait(photoId:string,to:Waiting){if(to==='pool'&&blocked(photoId))return;if(dump.slides.find(s=>s.photoId===photoId)?.locked){notify('That photo is locked in place. Unlock it on the dump screen first.');return}update(d=>moveToWaiting(d,photoId,to));buzz()}
 function findTarget(x:number,y:number):Target{
  const d=dragRef.current,el=document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-zone]');
  if(!el||!d)return null;
  const zone=el.dataset.zone as Zone;
  if(zone!=='post')return zone===d.from?null:{zone};
  const items=[...el.querySelectorAll<HTMLElement>('[data-slide-id]')].filter(i=>i.dataset.slideId!==d.slideId);
  return {zone:'post',index:items.filter(i=>{const r=i.getBoundingClientRect();return r.top+r.height/2<y}).length};
 }
 function edgeScroll(x:number,y:number){const el=document.elementFromPoint(x,y)?.closest<HTMLElement>('.ordering-scroll');if(!el)return;const r=el.getBoundingClientRect(),edge=48;if(y<r.top+edge)el.scrollTop-=Math.ceil((r.top+edge-y)/4);else if(y>r.bottom-edge)el.scrollTop+=Math.ceil((y-(r.bottom-edge))/4)}
 // Keep scrolling while a held photo sits near the top or bottom of a list.
 useEffect(()=>{if(!drag)return;let frame=0;const tick=()=>{const d=dragRef.current;if(d){edgeScroll(d.x,d.y);const t=findTarget(d.x,d.y);if(JSON.stringify(t)!==JSON.stringify(targetRef.current)){targetRef.current=t;setTarget(t)}}frame=requestAnimationFrame(tick)};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[!!drag]);

 function finish(commit:boolean){
  const d=dragRef.current,t=targetRef.current;
  if(d&&commit&&t){
   if(t.zone!=='post')wait(d.photo.id,t.zone);
   else if(!d.slideId)place(d.photo.id,t.index);
   else{const next=reorderSlides(dump.slides,d.slideId,t.index);if(next===dump.slides)notify(LOCKED);else{update(x=>({...x,slides:next}));buzz()}}
  }
  if(d)suppressClick.current=true;
  dragRef.current=null;targetRef.current=null;setDrag(null);setTarget(null);
 }
 useEffect(()=>{
  const move=(e:PointerEvent)=>{const p=pending.current;if(p&&!dragRef.current&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>SLOP){if(e.pointerType==='mouse')p.start();else{clearTimeout(p.timer);pending.current=null}}const d=dragRef.current;if(d){d.x=e.clientX;d.y=e.clientY;setDrag({...d})}};
  const end=(commit:boolean)=>()=>{if(pending.current){clearTimeout(pending.current.timer);pending.current=null}if(dragRef.current)finish(commit)};
  const up=end(true),cancel=end(false);
  addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',cancel);
  return()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',cancel)};
 });
 // Touch: hold briefly to pick a photo up, so a quick swipe still scrolls. Mouse: drag right away.
 function hold(e:ReactPointerEvent<HTMLElement>,p:Photo,from:Zone,slideId?:string){
  if(e.button!==0||(e.target as HTMLElement).closest('.ordering-send-back'))return;
  if(slideId&&dump.slides.find(s=>s.id===slideId)?.locked)return;
  suppressClick.current=false;
  const size=Math.min(96,e.currentTarget.getBoundingClientRect().width);
  const start=()=>{if(!pending.current)return;clearTimeout(pending.current.timer);const d={photo:p,slideId,from,x:pending.current.x,y:pending.current.y,size};pending.current=null;dragRef.current=d;setDrag(d);buzz()};
  pending.current={timer:e.pointerType==='mouse'?0:window.setTimeout(start,HOLD_MS),x:e.clientX,y:e.clientY,start};
 }
 const tapped=()=>{if(suppressClick.current){suppressClick.current=false;return false}return true};
 const showInPost=(slideId:string)=>{document.querySelector(`[data-slide-id="${slideId}"]`)?.scrollIntoView({block:'nearest',behavior:'smooth'});setFlash(slideId);setTimeout(()=>setFlash(f=>f===slideId?'':f),900)};
 const tile=(p:Photo,from:Waiting)=>{const at=placedAt.get(p.id),slide=at===undefined?undefined:slides[at];return <button key={p.id} className={'ordering-pile-tile'+(slide?' placed':'')+(drag?.photo.id===p.id?' lifted':'')} aria-label={slide?`${p.name} is number ${at!+1} in the posting order`:`Add ${p.name} to the end of the posting order`} onPointerDown={e=>hold(e,p,from,slide?.id)} onClick={()=>{if(!tapped())return;if(slide)showInPost(slide.id);else place(p.id,dump.slides.length)}}><Thumb photo={p}/>{slide&&<span className="ordering-placed-badge">{at!+1}</span>}</button>};
 const ready=(z:Waiting)=>target?.zone===z?' drop-ready':'';
 return <div className={'ordering-mode'+(drag?' dragging':'')} role="dialog" aria-modal="true" aria-label="Ordering mode" onContextMenu={e=>e.preventDefault()}>
  <header className="ordering-header"><div><h2>Ordering mode</h2><p>Hold a photo and drag it into the posting order, or tap it to add it to the end. Numbered photos in the pool are already placed.</p></div><button className="primary" onClick={close}>Done</button></header>
  <div className="ordering-columns">
   <div className="ordering-left">
    <section className={'ordering-pile ordering-pool'+ready('pool')} data-zone="pool" aria-label="Photo pool">
     <h3>Photo pool <small>{pool.length}</small></h3>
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
   <section className={'ordering-dump'+(target?.zone==='post'?' drop-ready':'')} data-zone="post" aria-label="Posting order">
    <h3>Posting order <small>{dump.slides.length}/{LIMIT}</small></h3>
    <div className="ordering-scroll">
     {slides.length?<ol className="ordering-list">{slides.map((s,i)=>{const p=photo(s.photoId)!;const others=slides.filter(x=>x.id!==drag?.slideId);const before=target?.zone==='post'&&others[target.index]?.id===s.id;const after=target?.zone==='post'&&target.index===others.length&&others.at(-1)?.id===s.id;return <li key={s.id} data-slide-id={s.id} className={'ordering-item'+(s.locked?' locked':'')+(drag?.slideId===s.id?' lifted':'')+(flash===s.id?' flash':'')+(before?' insert-before':'')+(after?' insert-after':'')} onPointerDown={e=>hold(e,p,'post',s.id)}>
      <span className="ordering-number">{i+1}</span>
      <div className="ordering-photo" style={{aspectRatio:String(ratios[dump.shape])}}><PhotoView photo={p} slide={s} shape={dump.shape}/></div>
      {s.locked?<span className="ordering-lock" aria-label="Locked in place"><Lock size={14}/></span>:<button className="ordering-send-back" aria-label={`Take photo ${i+1} out of the posting order`} onClick={()=>wait(s.photoId,'pool')}><Undo2 size={15}/></button>}
     </li>})}</ol>
     :<p className="ordering-empty">Drag photos here in the order you'll post them, or tap one on the left.</p>}
    </div>
   </section>
  </div>
  {drag&&<div className="ordering-ghost" style={{width:drag.size,left:drag.x-drag.size/2,top:drag.y-drag.size/2}} aria-hidden="true"><Thumb photo={drag.photo}/></div>}
 </div>;
}
