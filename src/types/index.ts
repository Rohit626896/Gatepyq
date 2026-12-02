export type QuestionType = 'MCQ' | 'MSQ' | 'NAT';
export interface Subject { id: string; slug: string; name: string; short: string; description: string; icon: string; color: string; topics: string[] }
export interface Question { id: string; subject: string; topic: string; year: number; session: string; type: QuestionType; marks: 1 | 2; text: string; options: string[]; answer: string[]; natRange?: [number, number, ...number[]]; explanation: string; source: 'demo' | 'verified' | 'imported'; sourceUrl?: string; gateoverflowUrl?: string; youtubeUrl?: string; published: boolean; paperSection?: 'General Aptitude' | 'Computer Science'; originalNumber?: number }
export type QuestionSummary = Omit<Question, 'text' | 'options' | 'answer' | 'natRange' | 'explanation'>;
export interface Attempt { id: string; questionId: string; answer: string[]; correct: boolean; at: string }
export interface PracticeFilter { subject?: string; topic?: string; year?: string; mode?: string }
