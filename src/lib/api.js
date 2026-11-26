import { demoApi } from './demo.js';
import { makeSupabaseApi } from './supabase.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** Supabase si l'application a été construite avec ses clés, sinon le mode démo local. */
export const api = url && key ? makeSupabaseApi(url, key) : demoApi;
