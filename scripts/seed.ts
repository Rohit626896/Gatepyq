import { demoQuestions } from '../src/lib/questions/catalog';
import { runImport } from './import-questions';
await runImport(demoQuestions,process.argv.includes('--apply'));
