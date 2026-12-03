import katex from 'katex';
import {Fragment,createElement} from 'react';
import {splitInlineMath,type InlinePart} from '@/lib/questions/math';
import {parseSourceTable, richContentBlocks} from '@/lib/questions/rich-content';
import {QuestionImage} from './question-image';

function Inline({text}:{text:string}) {
  const parts=text.split(/(<code>[\s\S]*?<\/code>)/g).flatMap<InlinePart|{type:'code';value:string}>(part=>part.startsWith('<code>')&&part.endsWith('</code>')
    ? [{type:'code' as const,value:part.slice(6,-7)}] : splitInlineMath(part));
  const prose=parts.filter(part=>part.type==='text').map(part=>part.value).join('');
  const boldMarks=(prose.match(/\*\*/g)||[]).length;
  const italicMarks=(prose.replace(/\*\*/g,'').match(/\*/g)||[]).length;
  let bold=false,italic=false,index=0;
  const inlineTags: string[]=[];
  const wrap=(node:React.ReactNode)=>{
    for(const tag of [...inlineTags].reverse())node=createElement(tag,null,node);
    return <Fragment key={index++}>{bold?<strong>{italic?<em>{node}</em>:node}</strong>:italic?<em>{node}</em>:node}</Fragment>;
  };
  return <>{parts.flatMap(part=>{
    if(part.type==='code')return [wrap(<code>{part.value}</code>)];
    if(part.type==='math')return [wrap(<span className="math" dangerouslySetInnerHTML={{__html:katex.renderToString(part.value,{displayMode:part.display,throwOnError:false,trust:false,strict:'ignore'})}}/>)];
    return part.value.split(/(\*\*|\*|<\/?(?:u|sub|sup)>)/g).map(piece=>{
      const tag=piece.match(/^<(\/?)(u|sub|sup)>$/);
      if(tag){
        if(!tag[1])inlineTags.push(tag[2]);
        else {const position=inlineTags.lastIndexOf(tag[2]);if(position>=0)inlineTags.splice(position,1);}
        return null;
      }
      if(piece==='**'&&boldMarks>0&&boldMarks%2===0){bold=!bold;return null;}
      if(piece==='*'&&italicMarks>0&&italicMarks%2===0){italic=!italic;return null;}
      return wrap(piece);
    });
  })}</>;
}
function tableCells(line:string) {
  const parts=splitInlineMath(line.replace(/^\s*\||\|\s*$/g,''));
  const cells=[''];
  for(const part of parts) {
    if(part.type==='math') {const mark=part.display?'$$':'$';cells[cells.length-1]+=mark+part.value+mark;continue;}
    const fragments=part.value.split(/(?<!\\)\|/);
    cells[cells.length-1]+=fragments[0];
    for(const fragment of fragments.slice(1))cells.push(fragment);
  }
  return cells.map(cell=>cell.trim().replace(/\\\|/g,'|'));
}
export function RichText({text}:{text:string}) {
  return <div className="rich-text">{richContentBlocks(text).map((block,index)=>{
    const sourceTable=parseSourceTable(block);
    if(sourceTable)return <div className="table-scroll source-table-scroll" key={index}><table className={`source-table ${sourceTable.bordered?'source-table-bordered':''}`}><tbody>{sourceTable.rows.map((row,rowIndex)=><tr key={rowIndex}>{row.map((cell,cellIndex)=>{const Cell=cell.header?'th':'td';return <Cell key={cellIndex} rowSpan={cell.rowSpan} colSpan={cell.colSpan}><RichText text={cell.text}/></Cell>;})}</tr>)}</tbody></table></div>;
    const image=block.match(/^!\[([^\]]+)\]\((https:\/\/[^\s)]+|\/(?!\/)[^\s)]+)\)$/);
    if(image)return <figure key={index}><QuestionImage src={image[2]} alt={image[1]}/></figure>;
    if(block.startsWith('```')||block.startsWith('int '))return <pre key={index}><code>{block.replace(/^```\w*\n?|```$/g,'')}</code></pre>;
    const lines=block.split('\n');
    if(lines.length>2&&lines[0].includes('|')&&/^\s*\|?[\s:|\-]+\|?\s*$/.test(lines[1]))return <div className="table-scroll" key={index}><table><thead><tr>{tableCells(lines[0]).map((cell,i)=><th key={i}><Inline text={cell}/></th>)}</tr></thead><tbody>{lines.slice(2).map((line,i)=><tr key={i}>{tableCells(line).map((cell,j)=><td key={j}><Inline text={cell}/></td>)}</tr>)}</tbody></table></div>;
    return <p key={index}><Inline text={block}/></p>;
  })}</div>;
}
