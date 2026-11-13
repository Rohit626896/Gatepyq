import { Dashboard } from '@/components/dashboard';
export const metadata={title:'My learning journey',robots:{index:false,follow:false}};
export const dynamicParams=false;
export function generateStaticParams(){return ['subjects','bookmarks','incorrect'].map(section=>({section}));}
export default async function Page({params}:{params:Promise<{section:string}>}){const {section}=await params;return <Dashboard section={section}/>;}
