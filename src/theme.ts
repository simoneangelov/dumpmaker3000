import {useEffect,useState} from 'react';
// index.html applies the saved theme before first paint; this keeps it in sync afterwards.
export type ThemePref='system'|'light'|'dark';
const KEY='dm-theme',media=()=>matchMedia('(prefers-color-scheme: dark)');
export function readThemePref():ThemePref{const v=localStorage.getItem(KEY);return v==='light'||v==='dark'?v:'system'}
export function applyTheme(pref:ThemePref){
 const dark=pref==='dark'||pref==='system'&&media().matches;
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.querySelector('meta[name=theme-color]')?.setAttribute('content',dark?'#18181a':'#f6f7f9');
}
export function useTheme(){
 const [pref,setPref]=useState<ThemePref>(readThemePref);
 useEffect(()=>{applyTheme(pref);if(pref!=='system')return;const m=media(),on=()=>applyTheme('system');m.addEventListener('change',on);return()=>m.removeEventListener('change',on)},[pref]);
 return [pref,(p:ThemePref)=>{if(p==='system')localStorage.removeItem(KEY);else localStorage.setItem(KEY,p);setPref(p)}] as const;
}
