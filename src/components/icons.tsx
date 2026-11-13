import { Calculator, CircuitBoard, Cpu, Code2, Workflow, Braces, Terminal, Monitor, Database, Network, type LucideProps } from 'lucide-react';
const icons={math:Calculator,circuit:CircuitBoard,cpu:Cpu,code:Code2,workflow:Workflow,braces:Braces,terminal:Terminal,monitor:Monitor,database:Database,network:Network};
export function SubjectIcon({name,...props}:LucideProps&{name:string}){const Icon=icons[name as keyof typeof icons]||Code2;return <Icon {...props}/>;}
