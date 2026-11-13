import type { MetadataRoute } from 'next';
export const dynamic='force-static';
export default function robots():MetadataRoute.Robots{return {rules:{userAgent:'*',allow:'/',disallow:['/dashboard/','/login/','/auth/','/practice/?']},sitemap:`${process.env.NEXT_PUBLIC_SITE_URL||'https://gatepyq-practice-rohit.rohit9911.chatgpt.site'}/sitemap.xml`};}
