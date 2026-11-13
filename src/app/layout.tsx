import type { Metadata } from 'next';
import { Providers } from '@/components/providers';
import { Header, Footer } from '@/components/layout';
import './globals.css';
import 'katex/dist/katex.min.css';
export const metadata:Metadata={metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_URL||'https://gatepyq-practice-rohit.rohit9911.chatgpt.site'),title:{default:'GATEPYQ — Master GATE, One PYQ at a Time',template:'%s | GATEPYQ'},description:'A calmer way to prepare for GATE Computer Science. Practise by subject, topic, or year with instant feedback and personal progress tracking.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" suppressHydrationWarning><body><Providers><a href="#main" className="skip-link">Skip to content</a><Header/><main id="main">{children}</main><Footer/></Providers></body></html>;}
