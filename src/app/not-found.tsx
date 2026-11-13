import Link from 'next/link';
export default function NotFound(){return <div className="container empty-state"><span className="eyebrow">404 · A SMALL DETOUR</span><h1>This page isn’t in the syllabus.</h1><p>Let’s get you back to your practice.</p><Link className="btn btn-primary" href="/practice">Back to practice →</Link></div>;}
