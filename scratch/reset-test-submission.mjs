import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://brgfdcmkxkwaiatryeix.supabase.co';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJyZ2ZkY21reGt3YWlhdHJ5ZWl4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MDk1ODY2MSwiZXhwIjoyMTA2NTM0NjYxfQ.ttHw-G5I_n6AvVBeIRolpBi7jRcFV7hcumCropkZvFM';

const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

async function reset() {
  // Xóa submission test vừa tạo để làm lại luồng hoàn chỉnh từ đầu
  const testSubId = 'acf7c2ad-0286-4cbf-9f28-4d3c5761245a';
  await supabase.from('evidence').delete().eq('submission_id', testSubId);
  await supabase.from('approval_history').delete().eq('submission_id', testSubId);
  const { error } = await supabase.from('submissions').delete().eq('id', testSubId);
  console.log('Reset test submission result:', error ? error.message : 'SUCCESS');
}
reset();

