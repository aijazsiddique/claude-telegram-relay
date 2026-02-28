import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase credentials:');
  console.error('   SUPABASE_URL:', supabaseUrl ? 'set' : 'MISSING');
  console.error('   SUPABASE_ANON_KEY:', supabaseKey ? 'set' : 'MISSING');
}

export const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey)
  : null as any; // Will fail gracefully in manager
