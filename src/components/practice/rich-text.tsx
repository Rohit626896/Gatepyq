import katex from 'katex';
import { splitInlineMath } from '@/lib/questions/math';
import { QuestionImage } from './question-image';
function Inline({text}:{text:string}){return <>{splitInlineMath(text).map((part,j)=>part.type==='math'?<span key={j} className="math" dangerouslySetInnerHTML={{__html:katex.renderToString(part.value,{displayMode:part.display,throwOnError:false,trust:false,strict:'ignore'})}}/>:part.value)}</>;}
export function RichText({text}:{text:string}){const blocks=text.split(/(```[\s\S]*?```)/g).flatMap(part=>part.startsWith('```')?[part]:part.split(/\n\n/)).filter(part=>part.trim());return <div className="rich-text">{blocks.map((paragraph,i)=>{
 const image=paragraph.match(/^!\[([^\]]+)\]\((https:\/\/[^\s)]+|\/(?!\/)[^\s)]+)\)$/);
 if(image)return <figure key={i}><QuestionImage src={image[2]} alt={image[1]}/><figcaption>{image[1]}</figcaption></figure>;
 if(paragraph.startsWith('int ')||paragraph.startsWith('```'))return <pre key={i}><code>{paragraph.replace(/```\w*\n?|```/g,'')}</code></pre>;
 const lines=paragraph.split('\n');if(lines.length>2&&lines[0].includes('|')&&/^\s*\|?[\s:|\-]+\|?\s*$/.test(lines[1])){const cells=(s:string)=>s.replace(/^\s*\||\|\s*$/g,'').split('|').map(c=>c.trim());return <div className="table-scroll" key={i}><table><thead><tr>{cells(lines[0]).map((c,j)=><th key={j}><Inline text={c}/></th>)}</tr></thead><tbody>{lines.slice(2).map((line,k)=><tr key={k}>{cells(line).map((c,j)=><td key={j}><Inline text={c}/></td>)}</tr>)}</tbody></table></div>;}
 return <p key={i}><Inline text={paragraph}/></p>;
 })}</div>;}
