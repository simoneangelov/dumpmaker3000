import {useRef,useState} from 'react';
import type {Library} from './db';
export function useLibraryHistory(initial:Library){const [lib,rawSet]=useState(initial),current=useRef(initial),past=useRef<Library[]>([]),future=useRef<Library[]>([]),last=useRef(0),group=useRef('');const [,tick]=useState(0);
 const setLib=(next:Library|((l:Library)=>Library))=>{const old=current.current;const value=typeof next==='function'?next(old):next;if(value===old)return;const key=editGroup(old,value);if(!key||key!==group.current||Date.now()-last.current>500){past.current=[...past.current.slice(-49),old]}group.current=key;last.current=Date.now();future.current=[];current.current=value;rawSet(value)};
 const load=(value:Library)=>{current.current=value;rawSet(value);past.current=[];future.current=[];last.current=0};
 const undo=()=>{const previous=past.current.pop();if(!previous)return;future.current.push(current.current);current.current=previous;rawSet(previous);last.current=0;tick(n=>n+1)};
 const redo=()=>{const next=future.current.pop();if(!next)return;past.current.push(current.current);current.current=next;rawSet(next);last.current=0;tick(n=>n+1)};
 return {lib,setLib,load,undo,redo,canUndo:past.current.length>0,canRedo:future.current.length>0};}

function editGroup(a:Library,b:Library){if(a.photos!==b.photos||a.dumps.length!==b.dumps.length)return '';const changed=b.dumps.filter((d,i)=>d!==a.dumps[i]);if(changed.length!==1)return '';const d=changed[0],old=a.dumps.find(x=>x.id===d.id);if(!old||d.slides.length!==old.slides.length||d.slides.some((s,i)=>s.id!==old.slides[i].id))return '';const slides=d.slides.filter((s,i)=>s!==old.slides[i]);if(slides.length!==1)return '';const s=slides[0],prev=old.slides.find(x=>x.id===s.id)!;const keys=Object.keys(s).filter(k=>JSON.stringify(s[k as keyof typeof s])!==JSON.stringify(prev[k as keyof typeof s]));if(keys.length!==1||!['adjust','note','stamp','x','y','border'].includes(keys[0]))return '';return d.id+'/'+s.id+'/'+keys[0];}
