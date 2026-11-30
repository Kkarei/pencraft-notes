/* ═══════════════════════════════════════════════════════════════════════════════════════════
 * js/config.js — deployment configuration (loaded first)
 *
 * Values moved verbatim out of the Supabase and Drive sections so every environment-specific
 * setting lives in one place. The Supabase anon key is a *public* client key by design:
 * data safety depends on Row Level Security policies in Supabase, not on hiding this key.
 * In a React/Vite port these become import.meta.env.VITE_* variables.
 * ═══════════════════════════════════════════════════════════════════════════════════════════ */
const SUPABASE_URL      = 'https://uyldmddvnzocplzqcqbc.supabase.co';       // e.g. https://xxxxx.supabase.co
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV5bGRtZGR2bnpvY3BsenFjcWJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MjE0ODgsImV4cCI6MjA5OTQ5NzQ4OH0.KozuRY1Ozip_kOipVTgtrA3BoGqbWUPw0l_7BGSiWnM';  // Settings → API → anon/public key
const GOOGLE_CLIENT_ID = 'YOUR_GOOGLE_CLIENT_ID'; // same Client ID used for Supabase's Google sign-in
