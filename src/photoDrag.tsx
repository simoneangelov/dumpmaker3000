import {useEffect,useRef,useState,type PointerEvent as ReactPointerEvent} from 'react';
import type {Photo} from './db';
import {buzz} from './model';

/** What is being dragged: a photo, the zone it was picked up in, and its slide if it is already in the posting order. */
export type Drag={photo:Photo;slideId?:string;from:string;x:number;y:number;size:number};
/** Where it would land. Only the ordered 'post' zone has an index. */
export type Target={zone:string;index?:number}|null;
const HOLD_MS=220,SLOP=8;
/** The nearest match under a point, looking through anything floating on top, such as a notification. */
const under=(x:number,y:number,selector:string)=>{for(const el of document.elementsFromPoint(x,y)){const hit=el.closest<HTMLElement>(selector);if(hit)return hit}return null};

export function Thumb({photo}:{photo:Photo}){const [url,setUrl]=useState('');useEffect(()=>{const u=URL.createObjectURL(photo.thumb);setUrl(u);return()=>URL.revokeObjectURL(u)},[photo.thumb]);return url?<img src={url} alt={photo.name} draggable={false}/>:<span className="ordering-thumb-blank"/>}
export const DragGhost=({drag}:{drag:Drag|null})=>drag&&<div className="ordering-ghost" style={{width:drag.size,left:drag.x-drag.size/2,top:drag.y-drag.size/2}} aria-hidden="true"><Thumb photo={drag.photo}/></div>;

/** Full-screen views: keep the page behind from scrolling, and close on Escape. */
export function useFullScreen(close:()=>void){useEffect(()=>{const prev=document.body.style.overflow;document.body.style.overflow='hidden';const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};addEventListener('keydown',key);return()=>{document.body.style.overflow=prev;removeEventListener('keydown',key)}},[close]);}

/** Drag photos between elements marked `data-zone`. In the 'post' zone, items marked `data-slide-id` give the drop position. */
export function usePhotoDrag(onDrop:(drag:Drag,target:NonNullable<Target>)=>void){
 const [drag,setDrag]=useState<Drag|null>(null),[target,setTarget]=useState<Target>(null);
 const dragRef=useRef<Drag|null>(null),targetRef=useRef<Target>(null),pending=useRef<{timer:number;x:number;y:number;start:()=>void;now:boolean}|null>(null),suppressClick=useRef(false);
 // While a photo is held, stop the page from scrolling under the finger (must be a non-passive listener).
 useEffect(()=>{const stop=(e:TouchEvent)=>{if(dragRef.current)e.preventDefault()};document.addEventListener('touchmove',stop,{passive:false});return()=>document.removeEventListener('touchmove',stop)},[]);
 function findTarget(x:number,y:number):Target{
  const d=dragRef.current,el=under(x,y,'[data-zone]');
  if(!el||!d)return null;
  const zone=el.dataset.zone!;
  if(zone!=='post')return zone===d.from?null:{zone};
  const items=[...el.querySelectorAll<HTMLElement>('[data-slide-id]')].filter(i=>i.dataset.slideId!==d.slideId);
  // On wide screens the cards wrap into rows, so within a row the drop position goes by left and right.
  const list=el.querySelector('.ordering-list'),wraps=!!list&&getComputedStyle(list).gridTemplateColumns.includes(' ');
  return {zone,index:items.filter(i=>{const r=i.getBoundingClientRect();return wraps?r.bottom<y||(r.top<=y&&r.left+r.width/2<x):r.top+r.height/2<y}).length};
 }
 function edgeScroll(x:number,y:number){const el=under(x,y,'.ordering-scroll');if(!el)return;const r=el.getBoundingClientRect(),edge=48;if(y<r.top+edge)el.scrollTop-=Math.ceil((r.top+edge-y)/4);else if(y>r.bottom-edge)el.scrollTop+=Math.ceil((y-(r.bottom-edge))/4)}
 // Keep scrolling while a held photo sits near the top or bottom of a list.
 useEffect(()=>{if(!drag)return;let frame=0;const tick=()=>{const d=dragRef.current;if(d){edgeScroll(d.x,d.y);const t=findTarget(d.x,d.y);if(JSON.stringify(t)!==JSON.stringify(targetRef.current)){targetRef.current=t;setTarget(t)}}frame=requestAnimationFrame(tick)};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)},[!!drag]);
 function finish(commit:boolean){
  const d=dragRef.current,t=targetRef.current;
  if(d&&commit&&t)onDrop(d,t);
  if(d)suppressClick.current=true;
  dragRef.current=null;targetRef.current=null;setDrag(null);setTarget(null);
 }
 useEffect(()=>{
  const move=(e:PointerEvent)=>{const p=pending.current;if(p&&!dragRef.current&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>SLOP){if(e.pointerType==='mouse'||p.now)p.start();else{clearTimeout(p.timer);pending.current=null}}const d=dragRef.current;if(d){d.x=e.clientX;d.y=e.clientY;setDrag({...d})}};
  const end=(commit:boolean)=>()=>{if(pending.current){clearTimeout(pending.current.timer);pending.current=null}if(dragRef.current)finish(commit)};
  const up=end(true),cancel=end(false);
  addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',cancel);
  return()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',cancel)};
 });
 /** Touch: hold briefly to pick a photo up, so a quick swipe still scrolls. Mouse, or a drag handle (`now`): drag as soon as it moves. */
 function hold(e:ReactPointerEvent<HTMLElement>,photo:Photo,from:string,slideId?:string,now=false){
  if(e.button!==0||(!now&&(e.target as HTMLElement).closest('.ordering-send-back,.ordering-controls')))return;
  suppressClick.current=false;
  const size=Math.min(96,e.currentTarget.getBoundingClientRect().width);
  const start=()=>{if(!pending.current)return;clearTimeout(pending.current.timer);const d={photo,slideId,from,x:pending.current.x,y:pending.current.y,size};pending.current=null;dragRef.current=d;setDrag(d);buzz()};
  pending.current={timer:e.pointerType==='mouse'||now?0:window.setTimeout(start,HOLD_MS),x:e.clientX,y:e.clientY,start,now};
 }
 /** False for the click that ends a drag. */
 const tapped=()=>{if(suppressClick.current){suppressClick.current=false;return false}return true};
 return {drag,target,hold,tapped};
}
