'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase/client';
import { localQuestions } from '@/lib/questions/library';
import { evaluate } from '@/lib/questions/engine';
import type { Question, Attempt } from '@/types';
interface State { questions:Question[]; attempts:Attempt[]; bookmarks:string[]; user:User|null; demo:boolean; ready:boolean; error:string; name:string; submit:(q:Question,a:string[])=>Promise<boolean>; bookmark:(id:string)=>Promise<void>; refresh:()=>Promise<void>; demoProfile:boolean; enterDemo:()=>void; logout:()=>Promise<void> }
const Context=createContext<State|null>(null);
const STORAGE='gatepyq-local-v2';
export function Providers({children}:{children:ReactNode}) {
 const [questions,setQuestions]=useState<Question[]>(supabase?[]:localQuestions);
 const [attempts,setAttempts]=useState<Attempt[]>([]); const [bookmarks,setBookmarks]=useState<string[]>([]); const [user,setUser]=useState<User|null>(null); const [name,setName]=useState('Learner'); const [ready,setReady]=useState(false); const [error,setError]=useState(''); const [demoProfile,setDemoProfile]=useState(false);
 const refresh=async()=>{ if(!supabase) return; setError(''); setReady(false); setAttempts([]); setBookmarks([]); try {
  const {data:{user:current}}=await supabase.auth.getUser(); setUser(current);
  // Public catalogue is deliberately bounded. Filtered server pagination can extend this repository as the library grows.
  const {data,error:e}=await supabase.from('questions').select('*').eq('publication_status','published').order('id').limit(1000); if(e) throw e;
  setQuestions((data??[]).map(r=>({id:r.id,subject:r.subject_id,topic:r.topic_id,year:r.year,session:r.session,type:r.question_type,marks:r.marks,text:r.question_text,options:r.options,answer:r.correct_answer,natRange:r.nat_range,explanation:r.explanation,source:r.source,sourceUrl:r.source_url,gateoverflowUrl:r.gateoverflow_url,youtubeUrl:r.youtube_url,published:true})));
  if(current){ const [a,b,p]=await Promise.all([supabase.from('question_attempts').select('*').eq('user_id',current.id).order('attempted_at'),supabase.from('bookmarks').select('question_id').eq('user_id',current.id),supabase.from('profiles').select('display_name').eq('id',current.id).single()]); if(a.error||b.error||p.error) throw a.error||b.error||p.error;
   setAttempts((a.data??[]).map(r=>({id:r.id,questionId:r.question_id,answer:r.submitted_answer,correct:r.is_correct,at:r.attempted_at})));setBookmarks((b.data??[]).map(r=>r.question_id));setName(p.data?.display_name||'Learner');
  } else {setAttempts([]);setBookmarks([]);setName('Learner');}
 }catch(e){setError(e instanceof Error?e.message:'Unable to load your library. Please try again.');}finally{setReady(true);} };
 useEffect(()=>{ if(!supabase){try{const data=JSON.parse(localStorage.getItem(STORAGE)||'{}');setAttempts(data.attempts||[]);setBookmarks(data.bookmarks||[]);setDemoProfile(!!data.profile);}catch{setError('Saved demo data could not be read. New activity will be saved in this browser.');}setReady(true);return;}void refresh();const {data}=supabase.auth.onAuthStateChange(()=>{setTimeout(()=>void refresh(),0);});return()=>data.subscription.unsubscribe(); // eslint-disable-next-line
 },[]);
 useEffect(()=>{if(ready&&!supabase){try{localStorage.setItem(STORAGE,JSON.stringify({attempts,bookmarks,profile:demoProfile}));}catch{setError('Browser storage is unavailable. Progress will last only while this page is open.');}}},[attempts,bookmarks,demoProfile,ready]);
 const submit=async(q:Question,answer:string[])=>{const correct=evaluate(q,answer);const attempt:Attempt={id:crypto.randomUUID(),questionId:q.id,answer,correct,at:new Date().toISOString()};if(supabase&&user){const {data,error:e}=await supabase.rpc('submit_answer',{p_question_id:q.id,p_answer:answer});if(e)throw new Error(e.message);attempt.correct=data.is_correct;attempt.id=data.id;attempt.at=data.attempted_at;}setAttempts(prev=>[...prev,attempt]);return attempt.correct;};
 const bookmark=async(id:string)=>{if(supabase&&!user)throw new Error('Please sign in to save bookmarks across devices.');const exists=bookmarks.includes(id);if(supabase&&user){const result=exists?await supabase.from('bookmarks').delete().eq('user_id',user.id).eq('question_id',id):await supabase.from('bookmarks').insert({user_id:user.id,question_id:id});if(result.error)throw new Error(result.error.message);}setBookmarks(prev=>exists?prev.filter(x=>x!==id):[...prev,id]);};
 return <Context.Provider value={{questions,attempts,bookmarks,user,name,demo:!supabase,ready,error,submit,bookmark,refresh,demoProfile,enterDemo:()=>setDemoProfile(true),logout:async()=>{if(supabase)await supabase.auth.signOut();setDemoProfile(false);}}}>{children}</Context.Provider>;
}
export function useApp(){const value=useContext(Context);if(!value)throw new Error('App provider missing');return value;}
