import { NextRequest } from 'next/server';
import { getCurrentUserSession } from '@/application/use-cases/auth/get-current-user';
import { getEffectiveUserPlanTierUseCase } from '@/application/use-cases/subscriptions/plan-entitlement';
import { handleParseBriefPostWithDeps } from '@/features/campaigns/lib/handle-parse-brief-post';
import { extractTextFromDocxBuffer } from '@/infrastructure/ai/docx-text-extractor';
import { parseBriefWithGemini } from '@/infrastructure/ai/gemini-brief-parser';

export const runtime = 'nodejs';

export async function POST(request: NextRequest): Promise<Response> {
  return handleParseBriefPostWithDeps(request, {
    getSession: getCurrentUserSession,
    getEffectivePlanTier: getEffectiveUserPlanTierUseCase,
    extractDocxText: extractTextFromDocxBuffer,
    parseBrief: parseBriefWithGemini,
  });
}
