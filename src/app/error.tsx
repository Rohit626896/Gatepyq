'use client';
export default function ErrorPage({reset}:{error:Error;reset:()=>void}){return <div className="container empty-state"><h1>A small interruption.</h1><p>Something went wrong loading this page. Your saved progress is still in its storage.</p><button className="btn btn-primary" onClick={reset}>Try again</button></div>;}
