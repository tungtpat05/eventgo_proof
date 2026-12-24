import { NextRequest, NextResponse } from 'next/server';
import { verifyPayOSWebhookData } from '@/infrastructure/payos/payos-client';
import { SupabaseTransactionRepository } from '@/infrastructure/repositories/supabase-transaction-repository';
import { SupabaseSubscriptionRepository } from '@/infrastructure/repositories/supabase-subscription-repository';
import { handlePayOSWebhookWithDeps } from '@/features/subscriptions/lib/handle-payos-webhook';

const txnRepo = new SupabaseTransactionRepository();
const subRepo = new SupabaseSubscriptionRepository();

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const result = await handlePayOSWebhookWithDeps(body, {
      verifyWebhook: verifyPayOSWebhookData,
      txnRepo,
      subRepo,
    });
    return NextResponse.json(result.body, { status: result.status });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Lỗi xử lý webhook';
    console.error('PayOS Webhook Handler Error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
