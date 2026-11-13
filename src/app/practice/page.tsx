import { PracticeClient } from '@/components/practice/practice-client';
import type { Metadata } from 'next';
export const metadata:Metadata={title:'The practice space',alternates:{canonical:'/practice/'},robots:{index:false,follow:true}};
export default function Page(){return <PracticeClient/>;}
