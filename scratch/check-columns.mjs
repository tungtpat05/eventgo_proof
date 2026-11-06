import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://brgfdcmkxkwaiatryeix.supabase.co';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJyZ2ZkY21reGt3YWlhdHJ5ZWl4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MDk1ODY2MSwiZXhwIjoyMTA2NTM0NjYxfQ.ttHw-G5I_n6AvVBeIRolpBi7jRcFV7hcumCropkZvFM';

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function check() {
  const { data: testSub, error: sErr } = await supabase.from('submissions').select('*').limit(1);
  console.log('Sample submission columns:', testSub ? Object.keys(testSub[0] || {}) : sErr);

  const { data: testEv, error: eErr } = await supabase.from('evidence').select('*').limit(1);
  console.log('Sample evidence columns:', testEv ? Object.keys(testEv[0] || {}) : eErr);
}
check();
