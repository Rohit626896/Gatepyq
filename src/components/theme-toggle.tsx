'use client';
import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
type Theme='light'|'dark';
export function ThemeToggle(){
 const [theme,setTheme]=useState<Theme>('dark');
 useEffect(()=>{let saved:Theme=document.documentElement.classList.contains('light')?'light':'dark';try{const value=localStorage.getItem('gatepyq-theme-v2');if(value==='light'||value==='dark')saved=value;}catch{}apply(saved);const sync=(e:StorageEvent)=>{if(e.key==='gatepyq-theme-v2'&&(e.newValue==='light'||e.newValue==='dark'))apply(e.newValue);};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);},[]);
 const apply=(value:Theme)=>{document.documentElement.classList.toggle('dark',value==='dark');document.documentElement.classList.toggle('light',value==='light');setTheme(value);};
 const choose=(value:Theme)=>{apply(value);try{localStorage.setItem('gatepyq-theme-v2',value);}catch{}};
 return <div className="theme-picker" role="group" aria-label="Color theme"><button type="button" className={theme==='light'?'selected':''} aria-pressed={theme==='light'} aria-label="Use light mode" title="Light mode" onClick={()=>choose('light')}><Sun size={15}/><span>Light</span></button><button type="button" className={theme==='dark'?'selected':''} aria-pressed={theme==='dark'} aria-label="Use dark mode" title="Dark mode" onClick={()=>choose('dark')}><Moon size={15}/><span>Dark</span></button></div>;
}
