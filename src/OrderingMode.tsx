import {useEffect,useRef,useState,type PointerEvent as ReactPointerEvent} from 'react';
import {Lock,Plus,Undo2} from 'lucide-react';
import {newSlide,type Dump,type Library,type Photo} from './db';
import {ratios} from './geometry';
import {PhotoView} from './PhotoView';
import {buzz,dumpToPile,pileToDump,reorderSlides} from './model';

type Props={lib:Library;dump:Dump;update:(fn:(d:Dump)=>Dump)=>void;notify:(s:string)=>void;close:()=>void;addToPile:()=>void};
type Drag={from:'pile'|'dump';id:string;photo:Photo;x:number;y:number;size:number};
type Target={zone:'pile'}|{zone:'dump';index:number}|null;
const LIMIT=20,HOLD_MS=220,SLOP=8;

function Thumb({photo}:{photo:Photo}){const [url,setUrl]=useState('');useEffect(()=>{const u=URL.createObjectURL(photo.thumb);setUrl(u);return()=>URL.revokeObjectURL(u)},[photo.thumb]);return url?<img src={url} alt={photo.name} draggable={false}/>:<span className="ordering-thumb-blank"/>}

/** Full-screen two-column view: maybe pile on the left, the dump's order on the right. */
export function OrderingMode({lib,dump,update,notify,close,addToPile}:Props){
 const [drag,setDrag]=useState<Drag|null>(null),[target,setTarget]=useState<Target>(null);
 const dragRef=useRef<Drag|null>(null),targetRef=useRef<Target>(null),pending=useRef<{timer:number;x:number;y:number;start:()=>void}|null>(null),suppressClick=useRef(false),root=useRef<HTMLDivElement>(null);
 const photo=(id:string)=>lib.photos.find(p=>p.id===id);
 const pile=(dump.bench||[]).map(photo).filter((p):p is Photo=>!!p&&!p.profileOnly);
 const slides=dump.slides.filter(s=>photo(s.photoId));

 useEffect(()=>{const prev=document.body.style.overflow;document.body.style.overflow='hidden';const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};addEventListener('keydown',key);return()=>{document.body.style.overflow=prev;removeEventListener('keydown',key)}},[close]);
 // While a photo is held, stop the page from scrolling under the finger (must be a non-passive listener).
 useEffect(()=>{const stop=(e:TouchEvent)=>{if(dragRef.current)e.preventDefault()};document.addEventListener('touchmove',stop,{passive:false});return()=>document.removeEventListener('touchmove',stop)},[]);

 function addToDump(photoId:string,index:number){
  if(dump.slides.length>=LIMIT){notify('A dump holds up to 20 photos. Drag one back to the maybe pile first.');return}
  const next=pileToDump(dump,photoId,index,newSlide(photoId));
  if(!next){notify('That spot would shift a locked photo. Unlock it on the dump screen first.');return}
  update(()=>next);buzz();
 }
 function findTarget(x:number,y:number):Target{
  const el=document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-zone]');
  if(!el)return null;
  if(el.dataset.zone==='pile')return dragRef.current?.from==='dump'?{zone:'pile'}:null;
  const items=[...el.querySelectorAll<HTMLElement>('[data-slide-id]')].filter(i=>i.dataset.slideId!==(dragRef.current?.from==='dump'?dragRef.current.id:''));
  const index=items.filter(i=>{const r=i.getBoundingClientRect();return r.top+r.height/2<y}).length;
  return {zone:'dump',index};
 }
 function edgeScroll(x:number,y:number){const el=document.elementFromPoint(x,y)?.closest<HTMLElement>('.ordering-scroll');if(!el)return;const r=el.getBoundingClientRect(),edge=56;if(y<r.top+edge)el.scrollTop-=Math.ceil((r.top+edge-y)/4);else if(y>r.bottom-edge)el.scrollTop+=Math.ceil((y-(r.bottom-edge))/4)}
 // Keep scrolling while a held photo sits near the top or bottom of a column.
 useEffect(()=>{if(!drag)return;let frame=0;const tick=()=>{const d=dragRef.current;if(d){edgeScroll(d.x,d.y);const t=findTarget(d.x,d.y);if(JSON.stringify(t)!==JSON.stringify(targetRef.current)){targetRef.current=t;setTarget(t)}}frame=requestAnimationFrame(tick)};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[!!drag]);

 function finish(commit:boolean){
  const d=dragRef.current,t=targetRef.current;
  if(d&&commit&&t){
   if(d.from==='pile'&&t.zone==='dump')addToDump(d.id,t.index);
   else if(d.from==='dump'&&t.zone==='pile'){update(x=>dumpToPile(x,d.id));buzz()}
   else if(d.from==='dump'&&t.zone==='dump'){const next=reorderSlides(dump.slides,d.id,t.index);if(next===dump.slides)notify('That move would shift a locked photo. Unlock it on the dump screen first.');else{update(x=>({...x,slides:next}));buzz()}}
  }
  if(d)suppressClick.current=true;
  dragRef.current=null;targetRef.current=null;setDrag(null);setTarget(null);
 }
 useEffect(()=>{
  const move=(e:PointerEvent)=>{const p=pending.current;if(p&&!dragRef.current){if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>SLOP){if(e.pointerType==='mouse')p.start();else{clearTimeout(p.timer);pending.current=null}}}const d=dragRef.current;if(d){d.x=e.clientX;d.y=e.clientY;setDrag({...d})}};
  const up=()=>{if(pending.current){clearTimeout(pending.current.timer);pending.current=null}if(dragRef.current)finish(true)};
  const cancel=()=>{if(pending.current){clearTimeout(pending.current.timer);pending.current=null}if(dragRef.current)finish(false)};
  addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',cancel);
  return()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',cancel)};
 });
 // Touch: hold briefly to pick a photo up, so a quick swipe still scrolls. Mouse: drag right away.
 function hold(e:ReactPointerEvent<HTMLElement>,from:'pile'|'dump',id:string,p:Photo){
  if(e.button!==0||(e.target as HTMLElement).closest('.ordering-send-back'))return;
  suppressClick.current=false;
  const size=Math.min(96,e.currentTarget.getBoundingClientRect().width);
  const start=()=>{if(!pending.current)return;clearTimeout(pending.current.timer);const d={from,id,photo:p,x:pending.current.x,y:pending.current.y,size};pending.current=null;dragRef.current=d;setDrag(d);buzz()};
  pending.current={timer:e.pointerType==='mouse'?0:window.setTimeout(start,HOLD_MS),x:e.clientX,y:e.clientY,start};
 }
 return <div className={'ordering-mode'+(drag?' dragging':'')} ref={root} role="dialog" aria-modal="true" aria-label="Ordering mode" onContextMenu={e=>e.preventDefault()}>
  <header className="ordering-header"><div><h2>Ordering mode</h2><p>Hold a photo, then drag it into your dump or up and down to reorder. Tap a maybe to add it to the end.</p></div><button className="primary" onClick={close}>Done</button></header>
  <div className="ordering-columns">
   <section className={'ordering-pile'+(target?.zone==='pile'?' drop-ready':'')} data-zone="pile" aria-label="Maybe pile">
    <h3>Maybe pile <small>{pile.length}</small></h3>
    <div className="ordering-scroll">
     {pile.length?<div className="ordering-pile-grid">{pile.map(p=><button key={p.id} className={'ordering-pile-tile'+(drag?.from==='pile'&&drag.id===p.id?' lifted':'')} aria-label={`Add ${p.name} to the end of the dump`} onPointerDown={e=>hold(e,'pile',p.id,p)} onClick={()=>{if(suppressClick.current){suppressClick.current=false;return}addToDump(p.id,dump.slides.length)}}><Thumb photo={p}/></button>)}</div>
     :<p className="ordering-empty">{dump.slides.length?'Drag photos here to take them out of the dump.':'Your maybe pile is empty.'}</p>}
     <button className="secondary ordering-add" onClick={addToPile}><Plus size={16}/>Add to maybe pile</button>
    </div>
   </section>
   <section className={'ordering-dump'+(target?.zone==='dump'?' drop-ready':'')} data-zone="dump" aria-label="In this dump">
    <h3>In this dump <small>{dump.slides.length}/{LIMIT}</small></h3>
    <div className="ordering-scroll">
     {slides.length?<ol className="ordering-list">{slides.map((s,i)=>{const p=photo(s.photoId)!;const others=slides.filter(x=>!(drag?.from==='dump'&&x.id===drag.id));const before=target?.zone==='dump'&&others[target.index]?.id===s.id;const after=target?.zone==='dump'&&target.index===others.length&&others.at(-1)?.id===s.id;return <li key={s.id} data-slide-id={s.id} className={'ordering-item'+(s.locked?' locked':'')+(drag?.from==='dump'&&drag.id===s.id?' lifted':'')+(before?' insert-before':'')+(after?' insert-after':'')} onPointerDown={e=>{if(!s.locked)hold(e,'dump',s.id,p)}}>
      <span className="ordering-number">{i+1}</span>
      <div className="ordering-photo" style={{aspectRatio:String(ratios[dump.shape])}}><PhotoView photo={p} slide={s} shape={dump.shape}/></div>
      {s.locked?<span className="ordering-lock" aria-label="Locked in place"><Lock size={14}/></span>:<button className="ordering-send-back" aria-label={`Move photo ${i+1} back to the maybe pile`} onClick={()=>{update(x=>dumpToPile(x,s.id));buzz()}}><Undo2 size={15}/></button>}
     </li>})}</ol>
     :<p className="ordering-empty">Drag photos here, or tap one on the left.</p>}
    </div>
   </section>
  </div>
  {drag&&<div className="ordering-ghost" style={{width:drag.size,left:drag.x-drag.size/2,top:drag.y-drag.size/2}} aria-hidden="true"><Thumb photo={drag.photo}/></div>}
 </div>;
}
