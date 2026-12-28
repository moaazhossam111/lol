import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { supabase_config } from './config.js';

const SUPABASE_URL = supabase_config?.url;
const SUPABASE_PUBLISHABLE_KEY = supabase_config?.anonKey;

if (
  !SUPABASE_URL ||
  !SUPABASE_PUBLISHABLE_KEY ||
  SUPABASE_URL.includes('YOUR_') ||
  SUPABASE_PUBLISHABLE_KEY.includes('YOUR_')
) {
  throw new Error('Add your Supabase project settings first.');
}

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true
    }
  }
);