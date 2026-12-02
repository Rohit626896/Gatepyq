import { localQuestions } from '../src/lib/questions/library';
import { runImport } from './import-questions';
await runImport(localQuestions,process.argv.includes('--apply'));
