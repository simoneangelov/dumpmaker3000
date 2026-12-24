import type {CSSProperties,PointerEvent as ReactPointerEvent,ReactNode} from 'react';
import {GripVertical,Lock} from 'lucide-react';
import type {Dump,Photo} from './db';
import {ratios} from './geometry';
import {PhotoView} from './PhotoView';
import type {Drag,Target} from './photoDrag';

type Props={dump:Dump;photos:Photo[];drag:Drag|null;target:Target;flash:string;hold:(e:ReactPointerEvent<HTMLElement>,p:Photo,from:string,slideId?:string,now?:boolean)=>void;edit:(slideId:string)=>void;takeOut:(photoId:string)=>void;takeOutLabel:(n:number)=>string;icon:ReactNode};
/** The dump's posting order as a numbered vertical list. */
export function PostList({dump,photos,drag,target,flash,hold,edit,takeOut,takeOutLabel,icon}:Props){
 const photo=(id:string)=>photos.find(p=>p.id===id);
 const slides=dump.slides.filter(s=>photo(s.photoId)),others=slides.filter(s=>s.id!==drag?.slideId);
 return <ol className="ordering-list">{slides.map((s,i)=>{const p=photo(s.photoId)!;const before=target?.zone==='post'&&others[target.index!]?.id===s.id;const after=target?.zone==='post'&&target.index===others.length&&others.at(-1)?.id===s.id;return <li key={s.id} data-slide-id={s.id} data-photo-id={s.photoId} className={'ordering-item'+(s.locked?' locked':'')+(drag?.slideId===s.id?' lifted':'')+(flash===s.photoId?' flash':'')+(before?' insert-before':'')+(after?' insert-after':'')} onPointerDown={e=>{if(!s.locked)hold(e,p,'post',s.id)}} onClick={e=>{if(!(e.target as HTMLElement).closest('.ordering-send-back,.ordering-grip'))edit(s.id)}}>
  {!s.locked&&<span className="ordering-grip" aria-hidden="true" title="Drag to reorder" onPointerDown={e=>{e.stopPropagation();hold(e,p,'post',s.id,true)}}><GripVertical size={18}/></span>}
  <span className="ordering-number">{i+1}</span>
  <span className="ordering-photo-slot"><button className="ordering-photo" aria-label={`Edit photo ${i+1}: ${p.name}`} style={{'--r':String(ratios[dump.shape])} as CSSProperties}><PhotoView photo={p} slide={s} shape={dump.shape}/></button></span>
  {s.locked?<span className="ordering-lock" aria-label="Locked in place"><Lock size={14}/></span>:<button className="ordering-send-back" aria-label={takeOutLabel(i+1)} onClick={()=>takeOut(s.photoId)}>{icon}</button>}
 </li>})}</ol>;
}
