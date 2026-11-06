import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://brgfdcmkxkwaiatryeix.supabase.co';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJyZ2ZkY21reGt3YWlhdHJ5ZWl4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MDk1ODY2MSwiZXhwIjoyMTA2NTM0NjYxfQ.ttHw-G5I_n6AvVBeIRolpBi7jRcFV7hcumCropkZvFM';

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function check() {
  const { data: subs } = await supabase.from('submissions').select('id, booth_id, status, current_round, evidence(*)');
  console.log('Submissions count:', subs?.length);
  for (const s of subs || []) {
    console.log(`Sub ${s.id}: status=${s.status}, current_round=${s.current_round}, evidence_count=${s.evidence?.length}`);
    for (const e of s.evidence || []) {
      console.log(`  - Evidence id=${e.id}, round_number=${e.round_number}, created_at=${e.created_at}`);
    }
  }
}
check();

