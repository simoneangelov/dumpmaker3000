import {useEffect,useRef,useState} from 'react';
import {ChevronDown} from 'lucide-react';
import {ratios,shapes,type Shape} from './geometry';

const Swatch=({shape}:{shape:Shape})=><span className="shape-swatch" style={{aspectRatio:String(ratios[shape])}}/>;
/** Shows the dump's current post shape. The other shapes only appear once it is tapped. */
export function PostShape({shape,onChange}:{shape:Shape;onChange:(shape:Shape)=>void}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
 const name=shapes.find(s=>s.shape===shape)?.name||shape;
 const close=()=>{setOpen(false);button.current?.focus()};
 useEffect(()=>{
  if(!open)return;
  const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close()};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key)};
 },[open]);
 return <div className="post-shape" ref={root}>
  <button ref={button} className={'secondary post-shape-button'+(open?' open':'')} aria-expanded={open} aria-controls="post-shape-options" onClick={()=>setOpen(o=>!o)}><Swatch shape={shape}/><span>Post shape: <strong>{name} {shape}</strong></span><ChevronDown size={15} className="filters-chevron"/></button>
  {open&&<div className="post-shape-options" id="post-shape-options" role="group" aria-label="Post shape">{shapes.map(s=><button key={s.shape} aria-pressed={s.shape===shape} className={s.shape===shape?'current':''} title={`${s.name} (${s.shape}): every photo is cropped to this shape`} onClick={()=>{onChange(s.shape);close()}}><span className="shape-slot"><Swatch shape={s.shape}/></span><span>{s.name}<small>{s.shape}</small></span></button>)}</div>}
 </div>;
}
