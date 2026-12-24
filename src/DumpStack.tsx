import {Check,Layers} from 'lucide-react';
import type {Dump,Photo} from './db';
import {Thumb} from './OrderingMode';
/** A closed dump in the photo bank: its photos piled up, opener on top, with the dump's name. */
export function DumpStack({dump,photos,count,tone,selected,open}:{dump:Dump;photos:Photo[];count:string;tone:string;selected:number;open:()=>void}){
 const top=photos.find(p=>p.id===dump.slides[0]?.photoId)||photos[0];
 const pile=[top,...photos.filter(p=>p!==top)].slice(0,3);
 return <button id={`dump-stack-${dump.id}`} className={`dump-stack ${tone}`} aria-expanded="false" aria-label={`${dump.name}, ${count} in this dump${selected?`, ${selected} selected`:''}. Show photos`} onClick={open}>
  <span className="dump-stack-pile" aria-hidden="true">{pile.map(p=><span className="dump-stack-photo" key={p.id}><Thumb photo={p}/></span>).reverse()}{!!selected&&<span className="selected-mark dump-stack-selected"><Check size={14}/>{selected}</span>}</span>
  <span className="dump-stack-label" aria-hidden="true"><Layers size={15}/><span className="dump-stack-title"><strong>{dump.name}</strong><small>{count}</small></span></span>
 </button>;
}
