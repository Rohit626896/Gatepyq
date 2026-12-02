import { supabaseConnectionConfig, type SupabaseEnvironment } from './supabase-connection';

export type DeploymentEnvironment = SupabaseEnvironment;

export function deploymentConfig(env: DeploymentEnvironment) {
  const required = (name: string) => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`Set ${name} before preparing a production build.`);
    return value;
  };
  const origin = (name: string) => {
    const value = required(name);
    let url: URL;
    try { url = new URL(value); } catch { throw new Error(`${name} must be a valid HTTPS origin.`); }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
      throw new Error(`${name} must be an HTTPS origin without credentials, a path, query, or fragment.`);
    }
    if (/^(localhost|127\.|\[::1\]|example\.(com|org|net)$)/i.test(url.hostname)) {
      throw new Error(`${name} must use the actual production hostname.`);
    }
    return url.origin;
  };
  const {supabaseUrl, publicKey} = supabaseConnectionConfig(env);
  const siteUrl = origin('NEXT_PUBLIC_SITE_URL');
  return {supabaseUrl, siteUrl, publicKey};
}
