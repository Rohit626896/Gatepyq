import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Providers } from '@/components/providers';
import { Header, Footer } from '@/components/layout';
import './globals.css';
import 'katex/dist/katex.min.css';
import './redesign.css';
import './themes.css';
import './home-progress.css';
import './practice.css';
import './footer.css';
const roboto=localFont({src:[{path:'./fonts/Roboto-normal.woff2',weight:'100 900',style:'normal'},{path:'./fonts/Roboto-italic.woff2',weight:'100 900',style:'italic'}],variable:'--font-roboto',display:'swap'});
export const metadata:Metadata={metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_URL||'https://gatepyq-practice-rohit.rohit9911.chatgpt.site'),title:{default:'GATEPYQ — Master GATE, One PYQ at a Time',template:'%s | GATEPYQ'},description:'A calmer way to prepare for GATE Computer Science. Practise by subject, topic, or year with instant feedback and personal progress tracking.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" className="dark" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:"try{var t=localStorage.getItem('gatepyq-theme-v2');if(t==='light'||t==='dark'){document.documentElement.classList.remove('light','dark');document.documentElement.classList.add(t)}}catch(e){}"}}/></head><body className={roboto.variable}><Providers><a href="#main" className="skip-link">Skip to content</a><Header/><main id="main">{children}</main><Footer/></Providers></body></html>;}
