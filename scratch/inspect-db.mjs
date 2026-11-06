import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://brgfdcmkxkwaiatryeix.supabase.co';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJyZ2ZkY21reGt3YWlhdHJ5ZWl4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MDk1ODY2MSwiZXhwIjoyMTA2NTM0NjYxfQ.ttHw-G5I_n6AvVBeIRolpBi7jRcFV7hcumCropkZvFM';

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function main() {
  const { data: members, error: mErr } = await supabase.from('campaign_members').select('*').eq('campaign_id', 'a2b0dd28-231d-41ef-ba71-30c1c03f2656');
  console.log('Campaign Members:', members?.length, mErr || '');
  console.dir(members, { depth: null });

  const { data: assignments, error: aErr } = await supabase.from('booth_approver_assignments').select('*');
  console.log('Booth Approver Assignments:', assignments?.length, aErr || '');
  console.dir(assignments, { depth: null });

  const { data: booths, error: bErr } = await supabase.from('booths').select('id, name, code, location_id, assigned_supervisor_id, assigned_approver_id');
  console.log('Booths:', booths?.length, bErr || '');
  console.dir(booths, { depth: null });

  const { data: submissions, error: sErr } = await supabase.from('submissions').select('id, booth_id, checklist_item_id, status, current_round');
  console.log('Submissions:', submissions?.length, sErr || '');
  console.dir(submissions, { depth: null });
}

main();
