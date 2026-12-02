import type {AuthChangeEvent, SupabaseClient} from '@supabase/supabase-js';
import type {Attempt} from '@/types';
import {CATALOGUE_COLUMNS, DATABASE_PAGE_SIZE, collectPages, questionSummaryFromRow} from './database';

export function needsAccountReload(event: AuthChangeEvent, previousId: string | null | undefined, nextId: string | null) {
  return previousId !== nextId || event === 'USER_UPDATED';
}

export function createLibraryLoader(client: SupabaseClient) {
  async function readCatalogue() {
    const rows = await collectPages(after => client.from('questions').select(CATALOGUE_COLUMNS, {count: 'exact'})
      .eq('publication_status', 'published').gt('id', after).order('id').limit(DATABASE_PAGE_SIZE), row => row.id);
    return rows.map(questionSummaryFromRow).sort((a, b) => b.year - a.year || a.session.localeCompare(b.session)
      || Number(b.paperSection === 'General Aptitude') - Number(a.paperSection === 'General Aptitude')
      || (a.originalNumber ?? 1000) - (b.originalNumber ?? 1000) || a.id.localeCompare(b.id));
  }
  let catalogue: ReturnType<typeof readCatalogue> | null = null;
  function getCatalogue() {
    if (!catalogue) {
      const request = readCatalogue();
      catalogue = request;
      void request.catch(() => { if (catalogue === request) catalogue = null; });
    }
    return catalogue;
  }

  async function readAccount(userId: string | null) {
    if (!userId) return {attempts: [] as Attempt[], bookmarks: [] as string[], name: 'Learner'};
    const [attempts, bookmarks, profile] = await Promise.all([
      collectPages<Record<string, unknown>>(after => client.rpc('get_my_latest_attempts', {p_after: after, p_limit: DATABASE_PAGE_SIZE}), row => row.question_id as string),
      collectPages(after => client.from('bookmarks').select('question_id', {count: 'exact'}).eq('user_id', userId)
        .gt('question_id', after).order('question_id').limit(DATABASE_PAGE_SIZE), row => row.question_id),
      client.from('profiles').select('display_name').eq('id', userId).single(),
    ]);
    if (profile.error) throw profile.error;
    return {
      attempts: attempts.map(row => ({id: row.id as string, questionId: row.question_id as string,
        answer: row.submitted_answer as string[], correct: row.is_correct as boolean, at: row.attempted_at as string}))
        .sort((a, b) => a.at.localeCompare(b.at)),
      bookmarks: bookmarks.map(row => row.question_id), name: profile.data?.display_name || 'Learner',
    };
  }

  return {
    invalidateCatalogue() { catalogue = null; },
    async load(userId: string | null) {
      // Public metadata and this account's private data do not depend on one another.
      const [questions, account] = await Promise.all([getCatalogue(), readAccount(userId)]);
      return {questions, ...account};
    },
  };
}
