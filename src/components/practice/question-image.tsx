'use client';
import { useState } from 'react';

export function QuestionImage({src, alt}: {src: string; alt: string}) {
 const [fallback, setFallback] = useState(false);
 const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
 const remote = projectUrl && src.startsWith('/questions/')
  ? projectUrl.replace(/\/$/, '') + '/storage/v1/object/public/question-assets/' + src.slice(1).split('/').map(encodeURIComponent).join('/')
  : src;
 return <img src={fallback ? src : remote} alt={alt} loading="lazy" onError={() => setFallback(true)}/>;
}
