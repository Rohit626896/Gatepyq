import type { MetadataRoute } from 'next';
export const dynamic='force-static';
export default function sitemap():MetadataRoute.Sitemap{const base=process.env.NEXT_PUBLIC_SITE_URL||'https://gatepyq-practice-rohit.rohit9911.chatgpt.site';return ['','/subjects/','/about/'].map(p=>({url:base+p,lastModified:new Date(),changeFrequency:'weekly',priority:p===''?1:0.7}));}
