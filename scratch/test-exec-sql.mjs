import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://brgfdcmkxkwaiatryeix.supabase.co';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJyZ2ZkY21reGt3YWlhdHJ5ZWl4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MDk1ODY2MSwiZXhwIjoyMTA2NTM0NjYxfQ.ttHw-G5I_n6AvVBeIRolpBi7jRcFV7hcumCropkZvFM';

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function test() {
  const rpcs = ['exec_sql', 'execute_sql', 'run_sql', 'exec'];
  for (const r of rpcs) {
    const { data, error } = await supabase.rpc(r, { sql: 'SELECT 1;' });
    console.log(r, error?.message || 'SUCCESS');
  }
}
test();

