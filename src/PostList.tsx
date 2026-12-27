import type {CSSProperties,KeyboardEvent,PointerEvent as ReactPointerEvent} from 'react';
import {GripVertical,Lock,LockOpen,Undo2} from 'lucide-react';
import type {Dump,Photo} from './db';
import {ratios} from './geometry';
import {PhotoView} from './PhotoView';
import type {Drag,Target} from './photoDrag';

type Props={dump:Dump;photos:Photo[];drag:Drag|null;target:Target;flash:string;hold:(e:ReactPointerEvent<HTMLElement>,p:Photo,from:string,slideId?:string,now?:boolean)=>void;edit:(slideId:string)=>void;takeOut:(photoId:string)=>void;toggleLock:(slideId:string)=>void;move:(slideId:string,to:number)=>void};
/** The dump's posting order as a vertical list of cards: the photo with its number on the left, the controls in a block on the right. */
export function PostList({dump,photos,drag,target,flash,hold,edit,takeOut,toggleLock,move}:Props){
 const photo=(id:string)=>photos.find(p=>p.id===id);
 const slides=dump.slides.filter(s=>photo(s.photoId)),others=slides.filter(s=>s.id!==drag?.slideId);
 /** The handle also works from the keyboard: up or left moves the photo one place earlier, down or right one later. */
 const moveByKey=(e:KeyboardEvent<HTMLElement>,id:string,i:number)=>{const to=i+(/^Arrow(Up|Left)$/.test(e.key)?-1:/^Arrow(Down|Right)$/.test(e.key)?1:0);if(to===i)return;e.preventDefault();if(to<0||to>=slides.length)return;const grip=e.currentTarget;move(id,to);requestAnimationFrame(()=>grip.focus())};
 return <ol className="ordering-list">{slides.map((s,i)=>{const p=photo(s.photoId)!;const before=target?.zone==='post'&&others[target.index!]?.id===s.id;const after=target?.zone==='post'&&target.index===others.length&&others.at(-1)?.id===s.id;return <li key={s.id} data-slide-id={s.id} data-photo-id={s.photoId} className={'ordering-item'+(s.locked?' locked':'')+(drag?.slideId===s.id?' lifted':'')+(flash===s.photoId?' flash':'')+(before?' insert-before':'')+(after?' insert-after':'')} onPointerDown={e=>{if(!s.locked)hold(e,p,'post',s.id)}} onClick={e=>{if(!(e.target as HTMLElement).closest('.ordering-controls'))edit(s.id)}}>
  <span className="ordering-photo-slot"><button className="ordering-photo" aria-label={`Edit photo ${i+1}: ${p.name}`} style={{'--r':String(ratios[dump.shape])} as CSSProperties}><PhotoView photo={p} slide={s} shape={dump.shape}/><span className="ordering-placed-badge">{i+1}</span></button></span>
  <div className="ordering-controls">
   <button className="ordering-lock" aria-pressed={!!s.locked} aria-label={`Lock photo ${i+1} in place`} title={s.locked?'Unlock':'Lock in place'} onClick={()=>toggleLock(s.id)}>{s.locked?<Lock size={16}/>:<LockOpen size={16}/>}</button>
   <button className="ordering-return" disabled={s.locked} aria-label={`Take photo ${i+1} out of Staging`} title="Take out of Staging" onClick={()=>takeOut(s.photoId)}><Undo2 size={16}/></button>
   <button className="ordering-grip" disabled={s.locked} aria-label={`Reorder photo ${i+1}: drag, or use the arrow keys`} title="Drag to reorder" onKeyDown={e=>moveByKey(e,s.id,i)} onPointerDown={e=>{e.stopPropagation();hold(e,p,'post',s.id,true)}}><GripVertical size={18}/></button>
  </div>
 </li>})}</ol>;
}
