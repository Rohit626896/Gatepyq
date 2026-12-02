'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase/client';
import { localQuestions } from '@/lib/questions/library';
import { evaluate } from '@/lib/questions/engine';
import { QUESTION_COLUMNS, DATABASE_PAGE_SIZE, collectPages, questionFromRow } from '@/lib/questions/database';
import { createLibraryLoader, needsAccountReload } from '@/lib/questions/loader';
import type { Question, QuestionSummary, Attempt } from '@/types';

interface State {
 questions: QuestionSummary[]; attempts: Attempt[]; bookmarks: string[]; user: User | null;
 demo: boolean; ready: boolean; error: string; name: string;
 submit: (q: Question, a: string[]) => Promise<boolean>; bookmark: (id: string) => Promise<void>;
 refresh: () => Promise<void>; loadQuestion: (id: string) => Promise<Question>;
 searchQuestionIds: (query: string) => Promise<string[]>;
 demoProfile: boolean; enterDemo: () => void; logout: () => Promise<void>;
}
const Context = createContext<State | null>(null);
const STORAGE = 'gatepyq-local-v2';

export function Providers({children}: {children: ReactNode}) {
 const [questions, setQuestions] = useState<QuestionSummary[]>(supabase ? [] : localQuestions);
 const [attempts, setAttempts] = useState<Attempt[]>([]);
 const [bookmarks, setBookmarks] = useState<string[]>([]);
 const [user, setUser] = useState<User | null>(null);
 const [name, setName] = useState('Learner');
 const [ready, setReady] = useState(false);
 const [error, setError] = useState('');
 const [demoProfile, setDemoProfile] = useState(false);
 const questionCache = useRef(new Map<string, Question>(supabase ? [] : localQuestions.map(q => [q.id, q])));
 const inFlight = useRef(new Map<string, Promise<Question>>());
 const refreshVersion = useRef(0);
 const accountId = useRef<string | null | undefined>(undefined);
 const libraryLoader = useRef<ReturnType<typeof createLibraryLoader> | null>(null);
 if (!libraryLoader.current && supabase) libraryLoader.current = createLibraryLoader(supabase);

 const loadQuestion = useCallback(async (id: string): Promise<Question> => {
  const cached = questionCache.current.get(id);
  if (cached) return cached;
  const pending = inFlight.current.get(id);
  if (pending) return pending;
  const request = (async () => {
   if (!supabase) throw new Error('Question not found.');
   const {data, error: e} = await supabase.from('questions').select(QUESTION_COLUMNS).eq('id', id).eq('publication_status', 'published').single();
   if (e) throw new Error(e.message);
   const question = questionFromRow(data);
   questionCache.current.set(id, question);
   return question;
  })();
  inFlight.current.set(id, request);
  try { return await request; } finally { inFlight.current.delete(id); }
 }, []);

 const searchQuestionIds = useCallback(async (query: string) => {
  if (!supabase) return localQuestions.filter(q => q.text.toLowerCase().includes(query.toLowerCase())).map(q => q.id);
  const pattern = '%' + query.replace(/[\\%_]/g, '\\$&') + '%';
  const rows = await collectPages(after => supabase!.from('questions').select('id').eq('publication_status', 'published')
   .ilike('question_text', pattern).gt('id', after).order('id').limit(DATABASE_PAGE_SIZE), row => row.id);
  return rows.map(row => row.id);
 }, []);

 const changeAccount = useCallback((current: User | null) => {
  const nextId = current?.id ?? null;
  if (accountId.current === nextId) return;
  accountId.current = nextId;
  refreshVersion.current++;
  setUser(current); setAttempts([]); setBookmarks([]); setName('Learner'); setReady(false);
 }, []);

 const loadAccount = useCallback(async (current: User | null) => {
  if (!libraryLoader.current) return;
  changeAccount(current);
  const version = ++refreshVersion.current;
  setError(''); setReady(false);
  try {
   const data = await libraryLoader.current.load(current?.id ?? null);
   if (version !== refreshVersion.current) return;
   setUser(current); setQuestions(data.questions); setAttempts(data.attempts); setBookmarks(data.bookmarks); setName(data.name);
  } catch (e) {
   if (version === refreshVersion.current) {
    setError(e instanceof Error ? e.message : (e as {message?: string})?.message || 'Unable to load your library. Please try again.');
   }
  } finally { if (version === refreshVersion.current) setReady(true); }
 }, [changeAccount]);

 const refresh = useCallback(async () => {
  if (!supabase) return;
  const version = refreshVersion.current;
  try {
   // Browser session data only drives presentation. Database RLS still verifies
   // the access token and authorizes every private read and write.
   const {data: {session}, error: authError} = await supabase.auth.getSession();
   if (version !== refreshVersion.current) return;
   if (authError) throw authError;
   libraryLoader.current?.invalidateCatalogue();
   questionCache.current.clear();
   await loadAccount(session?.user ?? null);
  } catch (e) {
   if (version === refreshVersion.current) {
    setError(e instanceof Error ? e.message : 'Unable to restore your session. Please try again.');
    setReady(true);
   }
  }
 }, [loadAccount]);

 useEffect(() => {
  if (!supabase) {
   try { const data = JSON.parse(localStorage.getItem(STORAGE) || '{}'); setAttempts(data.attempts || []); setBookmarks(data.bookmarks || []); setDemoProfile(!!data.profile); }
   catch { setError('Saved data could not be read. New activity will be saved in this browser.'); }
   setReady(true); return;
  }
  let active = true;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const {data} = supabase.auth.onAuthStateChange((event, session) => {
   if (!active || !needsAccountReload(event, accountId.current, session?.user.id ?? null)) return;
   const current = session?.user ?? null;
   // Clear the previous account immediately, before any pending response can land.
   changeAccount(current);
   const version = refreshVersion.current;
   // Start database work outside Supabase's synchronous auth callback/lock.
   const timer = setTimeout(() => {
    timers.delete(timer);
    if (active && version === refreshVersion.current) void loadAccount(current);
   }, 0);
   timers.add(timer);
  });
  return () => {
   active = false; timers.forEach(clearTimeout); data.subscription.unsubscribe();
   refreshVersion.current++; accountId.current = undefined;
  };
 }, [changeAccount, loadAccount]);

 useEffect(() => {
  if (ready && !supabase) {
   try { localStorage.setItem(STORAGE, JSON.stringify({attempts, bookmarks, profile: demoProfile})); }
   catch { setError('Browser storage is unavailable. Progress will last only while this page is open.'); }
  }
 }, [attempts, bookmarks, demoProfile, ready]);

 const submit = async (q: Question, answer: string[]) => {
  const attempt: Attempt = {id: crypto.randomUUID(), questionId: q.id, answer, correct: evaluate(q, answer), at: new Date().toISOString()};
  if (supabase && user) {
   const {data, error: e} = await supabase.rpc('submit_answer', {p_question_id: q.id, p_answer: answer});
   if (e) throw new Error(e.message);
   attempt.correct = data.is_correct; attempt.id = data.id; attempt.at = data.attempted_at;
  }
  setAttempts(prev => [...prev, attempt]);
  return attempt.correct;
 };
 const bookmark = async (id: string) => {
  if (supabase && !user) throw new Error('Please sign in to save bookmarks across devices.');
  const exists = bookmarks.includes(id);
  if (supabase && user) {
   const result = exists ? await supabase.from('bookmarks').delete().eq('user_id', user.id).eq('question_id', id)
    : await supabase.from('bookmarks').insert({user_id: user.id, question_id: id});
   if (result.error) throw new Error(result.error.message);
  }
  setBookmarks(prev => exists ? prev.filter(x => x !== id) : [...prev, id]);
 };
 return <Context.Provider value={{questions, attempts, bookmarks, user, name, demo: !supabase, ready, error,
  submit, bookmark, refresh, loadQuestion, searchQuestionIds, demoProfile, enterDemo: () => setDemoProfile(true),
  logout: async () => { if (supabase) await supabase.auth.signOut(); setDemoProfile(false); }}}>{children}</Context.Provider>;
}
export function useApp() { const value = useContext(Context); if (!value) throw new Error('App provider missing'); return value; }
