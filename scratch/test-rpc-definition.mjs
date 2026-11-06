import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://brgfdcmkxkwaiatryeix.supabase.co';
const SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJyZ2ZkY21reGt3YWlhdHJ5ZWl4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5MDk1ODY2MSwiZXhwIjoyMTA2NTM0NjYxfQ.ttHw-G5I_n6AvVBeIRolpBi7jRcFV7hcumCropkZvFM';

const adminClient = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

async function check() {
  const { data: linkData, error: lErr } = await adminClient.auth.admin.generateLink({
    type: 'magiclink',
    email: 'rcquadcopter111@gmail.com',
  });
  if (lErr) return console.error('Link err:', lErr);

  const userClient = createClient(SUPABASE_URL, 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJyZ2ZkY21reGt3YWlhdHJ5ZWl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5NTg2NjEsImV4cCI6MjEwNjUzNDY2MX0.l9ETtNlU2f23IVmYU_zTUC-dxKHsiOw_9g4-AI-ynHI');
  const { data: sessionData, error: sErr } = await userClient.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: 'magiclink',
  });
  if (sErr) return console.error('Verify err:', sErr);

  console.log('Signed in as:', sessionData.user.email, sessionData.user.id);

  // Lấy checklist items của booth
  const { data: boothItems } = await userClient.from('checklist_items').select('*').limit(1);
  console.log('Checklist item:', boothItems?.[0]?.id);

  const { data, error } = await userClient.rpc('submit_evidence', {
    p_booth_id: 'c49fd4a5-5983-421b-8697-1ae466380e57',
    p_checklist_item_id: boothItems[0].id,
    p_notes: 'Test RPC call',
    p_photos: [
      {
        imageUrl: 'https://example.com/test.jpg',
        cloudinaryPublicId: 'test1234',
        latitude: 21.028511,
        longitude: 105.854444,
      }
    ]
  });

  console.log('RPC result:', data, 'error:', error);
}
check();
