import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_AI_BRIEF_FILE_BYTES,
  MAX_AI_BRIEF_TEXT_CHARS,
  type AiBriefDraft,
} from '../src/application/validation/ai-brief-schema';
import type { CurrentUserSession } from '../src/application/use-cases/auth/get-current-user';
import { ChecklistCategory, SubscriptionPlanTier } from '../src/domain/enums';
import { ValidationError } from '../src/domain/errors';
import {
  AiConfigurationError,
  AiParseResponseError,
  AiRateLimitError,
  AiUnrecognizableBriefError,
  type ParseBriefInput,
} from '../src/infrastructure/ai/gemini-brief-parser';
import {
  handleParseBriefPostWithDeps,
  type ParseBriefRouteDeps,
} from '../src/features/campaigns/lib/handle-parse-brief-post';

function createSession(overrides: Partial<CurrentUserSession['user']> = {}): CurrentUserSession {
  return {
    user: {
      id: 'user-pro-1',
      email: 'agency@eventgo.vn',
      fullName: 'Agency Manager',
      avatarUrl: null,
      phone: null,
      isSystemAdmin: false,
      plan: SubscriptionPlanTier.PRO,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
      ...overrides,
    },
    organizationName: 'EventGo Agency',
  };
}

function createSampleDraft(): AiBriefDraft {
  return {
    campaign: {
      title: 'Roadshow Summer 2026',
      brandName: 'FreshDrink',
      description: 'Mall activation',
      companyName: 'FreshDrink JSC',
      companyTaxCode: '',
      companyAddress: '',
      companyContactName: '',
      companyContactEmail: '',
      companyContactPhone: '',
      startDate: '',
      endDate: '',
    },
    locations: [
      {
        tempId: 'loc-1',
        name: 'Vincom Thao Dien',
        address: '161 Vo Nguyen Giap',
        city: 'TP.HCM',
        booths: [
          {
            tempId: 'booth-1',
            name: 'Main Booth A',
            code: 'VTD-A',
            description: 'Ground floor',
          },
        ],
      },
    ],
    checklistItems: [
      {
        tempId: 'chk-1',
        title: 'Backdrop visible',
        description: 'Front photo',
        category: ChecklistCategory.BRANDING,
        isRequired: true,
      },
    ],
    assumptions: [],
    missingInfoHints: [],
  };
}

function createMultipartRequest(options: {
  briefText?: string;
  file?: File;
  locale?: string;
  cookie?: string;
}): Request {
  const formData = new FormData();
  if (options.briefText !== undefined) {
    formData.set('briefText', options.briefText);
  }
  if (options.file !== undefined) {
    formData.set('briefFile', options.file);
  }
  if (options.locale !== undefined) {
    formData.set('locale', options.locale);
  }
  const headers = new Headers();
  if (options.cookie) {
    headers.set('cookie', options.cookie);
  }
  return new Request('http://localhost:3000/api/ai/parse-brief', {
    method: 'POST',
    body: formData,
    headers,
  });
}

function createDeps(overrides: Partial<ParseBriefRouteDeps> = {}): ParseBriefRouteDeps {
  return {
    getSession: async () => createSession(),
    getEffectivePlanTier: async () => SubscriptionPlanTier.PRO,
    extractDocxText: async () => 'Extracted DOCX brief text for FreshDrink activation campaign',
    parseBrief: async () => createSampleDraft(),
    ...overrides,
  };
}

describe('POST /api/ai/parse-brief route handler', () => {
  test('returns 401 when unauthenticated', async () => {
    let planChecked = false;
    const req = createMultipartRequest({ briefText: 'Activation brief at Vincom Mega Mall' });
    const res = await handleParseBriefPostWithDeps(
      req,
      createDeps({
        getSession: async () => null,
        getEffectivePlanTier: async () => {
          planChecked = true;
          return SubscriptionPlanTier.PRO;
        },
      })
    );

    assert.equal(res.status, 401);
    const body = (await res.json()) as { success: boolean; errorCode?: string };
    assert.equal(body.success, false);
    assert.equal(planChecked, false);
  });

  test('returns 403 when isSystemAdmin is true', async () => {
    let parsed = false;
    const req = createMultipartRequest({ briefText: 'Activation brief at Vincom Mega Mall' });
    const res = await handleParseBriefPostWithDeps(
      req,
      createDeps({
        getSession: async () => createSession({ isSystemAdmin: true }),
        parseBrief: async () => {
          parsed = true;
          return createSampleDraft();
        },
      })
    );

    assert.equal(res.status, 403);
    const body = (await res.json()) as { success: boolean; errorCode?: string };
    assert.equal(body.success, false);
    assert.equal(parsed, false);
  });

  test('returns 403 with errorCode ERR_PLAN_UPGRADE_REQUIRED for FREE and STARTER', async () => {
    for (const tier of [SubscriptionPlanTier.FREE, SubscriptionPlanTier.STARTER]) {
      let parsed = false;
      const req = createMultipartRequest({ briefText: 'Activation brief at Vincom Mega Mall' });
      const res = await handleParseBriefPostWithDeps(
        req,
        createDeps({
          getEffectivePlanTier: async () => tier,
          parseBrief: async () => {
            parsed = true;
            return createSampleDraft();
          },
        })
      );

      assert.equal(res.status, 403);
      const body = (await res.json()) as { success: boolean; errorCode?: string };
      assert.equal(body.success, false);
      assert.equal(body.errorCode, 'ERR_PLAN_UPGRADE_REQUIRED');
      assert.equal(parsed, false);
    }
  });

  test('returns 413 when uploaded file exceeds 4 MB', async () => {
    const oversized = new Uint8Array(MAX_AI_BRIEF_FILE_BYTES + 1);
    oversized.set([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    const file = new File([oversized], 'huge-brief.pdf', { type: 'application/pdf' });

    const req = createMultipartRequest({ file });
    const res = await handleParseBriefPostWithDeps(req, createDeps());

    assert.equal(res.status, 413);
    const body = (await res.json()) as { success: boolean };
    assert.equal(body.success, false);
  });

  test('returns 400 on disallowed extension, MIME spoof, invalid magic bytes, or oversized extracted text', async () => {
    // Disallowed .exe
    const exeFile = new File([Buffer.from('MZfake')], 'brief.exe', {
      type: 'application/octet-stream',
    });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: exeFile }), createDeps())).status,
      400
    );

    // Disallowed .zip
    const zipFile = new File([Buffer.from([0x50, 0x4b, 0x03, 0x04])], 'archive.zip', {
      type: 'application/zip',
    });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: zipFile }), createDeps())).status,
      400
    );

    // Spoofed .pdf lacking %PDF-
    const badPdf = new File([Buffer.from('<html>not pdf</html>')], 'brief.pdf', {
      type: 'application/pdf',
    });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: badPdf }), createDeps())).status,
      400
    );

    // Spoofed .docx lacking PK header
    const badDocx = new File([Buffer.from('%PDF-1.7 not docx')], 'brief.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    assert.equal(
      (
        await handleParseBriefPostWithDeps(
          createMultipartRequest({ file: badDocx }),
          createDeps({
            extractDocxText: async () => {
              throw new ValidationError('Invalid .docx file: missing PKZIP header signature.');
            },
          })
        )
      ).status,
      400
    );

    // Spoofed .jpg lacking FF D8 FF
    const badJpg = new File([Buffer.from('not-jpeg-data')], 'photo.jpg', { type: 'image/jpeg' });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: badJpg }), createDeps())).status,
      400
    );

    // Spoofed .png lacking 89 50 4E 47
    const badPng = new File([Buffer.from('not-png-data')], 'photo.png', { type: 'image/png' });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: badPng }), createDeps())).status,
      400
    );

    // Spoofed .webp (RIFF....WAVE instead of RIFF....WEBP)
    const badWebp = new File(
      [Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45])],
      'photo.webp',
      { type: 'image/webp' }
    );
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: badWebp }), createDeps())).status,
      400
    );

    // Binary .txt containing null byte
    const binaryTxt = new File([Buffer.from([0x41, 0x00, 0x42, 0x43])], 'notes.txt', {
      type: 'text/plain',
    });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: binaryTxt }), createDeps())).status,
      400
    );

    // Huge extracted .docx text exceeding MAX_AI_BRIEF_TEXT_CHARS
    const validPkDocx = new File([Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00])], 'giant.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    assert.equal(
      (
        await handleParseBriefPostWithDeps(
          createMultipartRequest({ file: validPkDocx }),
          createDeps({
            extractDocxText: async () => 'x'.repeat(MAX_AI_BRIEF_TEXT_CHARS + 1),
          })
        )
      ).status,
      400
    );
  });

  test('returns 400 when text < 10 chars and file is missing, or text > 30,000 chars', async () => {
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({}), createDeps())).status,
      400
    );

    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ briefText: 'short' }), createDeps())).status,
      400
    );

    assert.equal(
      (
        await handleParseBriefPostWithDeps(
          createMultipartRequest({ briefText: 'a'.repeat(MAX_AI_BRIEF_TEXT_CHARS + 1) }),
          createDeps()
        )
      ).status,
      400
    );

    // Non-multipart body returns 400
    const nonMultipartReq = new Request('http://localhost:3000/api/ai/parse-brief', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ briefText: 'hello world event brief' }),
    });
    assert.equal((await handleParseBriefPostWithDeps(nonMultipartReq, createDeps())).status, 400);

    // Invalid UTF-8 .txt returns 400
    const invalidUtf8Txt = new File([Buffer.from([0xff, 0xfe, 0xfd])], 'bad.txt', {
      type: 'text/plain',
    });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: invalidUtf8Txt }), createDeps())).status,
      400
    );

    // Oversized .txt exceeding MAX_AI_BRIEF_TEXT_CHARS returns 400
    const hugeTxt = new File(['a'.repeat(MAX_AI_BRIEF_TEXT_CHARS + 1)], 'huge.txt', {
      type: 'text/plain',
    });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: hugeTxt }), createDeps())).status,
      400
    );
  });

  test('handles malformed NEXT_LOCALE cookie gracefully and protects against dependency throws', async () => {
    const req = createMultipartRequest({
      briefText: 'Sampling activation brief at Lotte Mart District 7',
      cookie: 'NEXT_LOCALE=%E0%A4%A',
    });
    const res = await handleParseBriefPostWithDeps(req, createDeps());
    assert.equal(res.status, 200);

    const secret = 'AIzaSySecretInSessionLookup999';
    const throwingDepsRes = await handleParseBriefPostWithDeps(
      createMultipartRequest({ briefText: 'Sampling activation brief at Lotte Mart District 7' }),
      createDeps({
        getEffectivePlanTier: async () => {
          throw new Error(`Database error with ${secret}`);
        },
      })
    );
    assert.equal(throwingDepsRes.status, 500);
    const bodyText = await throwingDepsRes.text();
    assert.equal(bodyText.includes(secret), false);
  });

  test('maps 422, 429, 502, 503, and unexpected 500 without leaking GEMINI_API_KEY or stack traces', async () => {
    const leakedKey = 'AIzaSyTopSecretKeyDoNotExpose777';
    const cases: Array<{ err: Error; status: number }> = [
      { err: new AiUnrecognizableBriefError('Unrecognizable'), status: 422 },
      { err: new AiRateLimitError('Rate limited'), status: 429 },
      { err: new AiParseResponseError('Parse error'), status: 502 },
      { err: new AiConfigurationError(`Missing or bad key ${leakedKey}`), status: 503 },
      { err: new Error(`Unexpected crash ${leakedKey}\n    at secretFn (/app/secret.ts:12:3)`), status: 500 },
    ];

    for (const c of cases) {
      const req = createMultipartRequest({
        briefText: 'Sampling campaign at Vincom Center Dong Khoi',
      });
      const res = await handleParseBriefPostWithDeps(
        req,
        createDeps({
          parseBrief: async () => {
            throw c.err;
          },
        })
      );

      assert.equal(res.status, c.status);
      const rawBody = await res.text();
      assert.equal(rawBody.includes(leakedKey), false, 'Response must not leak API key');
      assert.equal(rawBody.includes('/app/secret.ts'), false, 'Response must not leak stack trace paths');
      const parsed = JSON.parse(rawBody) as { success: boolean; error: string; errorCode: string };
      assert.equal(parsed.success, false);
      assert.ok(parsed.error.length > 0);
      assert.ok(parsed.errorCode.length > 0);
    }
  });

  test('returns 200 { success: true, data: AiBriefDraft } for valid PRO text, .docx, and .pdf inputs', async () => {
    const capturedInputs: ParseBriefInput[] = [];
    const expectedDraft = createSampleDraft();

    const deps = createDeps({
      parseBrief: async (input) => {
        capturedInputs.push(input);
        return expectedDraft;
      },
    });

    // 1. Text input + NEXT_LOCALE=en cookie
    const textRes = await handleParseBriefPostWithDeps(
      createMultipartRequest({
        briefText: 'Summer activation at Aeon Mall Binh Tan for Brand FreshDrink',
        cookie: 'NEXT_LOCALE=en; other=1',
      }),
      deps
    );
    assert.equal(textRes.status, 200);
    const textJson = (await textRes.json()) as { success: boolean; data: AiBriefDraft };
    assert.equal(textJson.success, true);
    assert.deepEqual(textJson.data, expectedDraft);
    assert.equal(capturedInputs[0].locale, 'en');
    assert.equal(capturedInputs[0].inlineFile, undefined);
    assert.ok(capturedInputs[0].text?.includes('Aeon Mall Binh Tan'));

    // 2. DOCX input + optional note
    const docxBytes = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
    const docxFile = new File([docxBytes], 'brief.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const docxRes = await handleParseBriefPostWithDeps(
      createMultipartRequest({
        briefText: 'Note: outdoor booths only',
        file: docxFile,
      }),
      deps
    );
    assert.equal(docxRes.status, 200);
    assert.equal(capturedInputs[1].locale, 'vi');
    assert.equal(capturedInputs[1].inlineFile, undefined);
    assert.ok(capturedInputs[1].text?.includes('Note: outdoor booths only'));
    assert.ok(capturedInputs[1].text?.includes('Extracted DOCX brief text'));

    // 3. PDF input
    const pdfBytes = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF');
    const pdfFile = new File([pdfBytes], 'brief.pdf', { type: 'application/pdf' });
    const pdfRes = await handleParseBriefPostWithDeps(
      createMultipartRequest({ file: pdfFile }),
      deps
    );
    assert.equal(pdfRes.status, 200);
    assert.equal(capturedInputs[2].inlineFile?.mimeType, 'application/pdf');
    assert.equal(capturedInputs[2].inlineFile?.base64, pdfBytes.toString('base64'));

    // 4. TXT, MD, JPG, PNG, WEBP valid inputs (including MIME charset parameter)
    const txtFile = new File(['Brief: Brand activation at AEON Tan Phu'], 'brief.txt', {
      type: 'text/plain; charset=utf-8',
    });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: txtFile }), deps)).status,
      200
    );
    assert.ok(capturedInputs[3].text?.includes('AEON Tan Phu'));

    const mdFile = new File(['# Brief\nActivation roadshow'], 'brief.md', {
      type: 'text/markdown; charset=utf-8',
    });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: mdFile }), deps)).status,
      200
    );
    assert.ok(capturedInputs[4].text?.includes('Activation roadshow'));

    const jpgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const jpgFile = new File([jpgBytes], 'brief.jpg', { type: 'image/jpeg' });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: jpgFile }), deps)).status,
      200
    );
    assert.equal(capturedInputs[5].inlineFile?.mimeType, 'image/jpeg');

    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pngFile = new File([pngBytes], 'brief.png', { type: 'image/png' });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: pngFile }), deps)).status,
      200
    );
    assert.equal(capturedInputs[6].inlineFile?.mimeType, 'image/png');

    const webpBytes = Buffer.from([
      0x52, 0x49, 0x46, 0x46, 0x12, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const webpFile = new File([webpBytes], 'brief.webp', { type: 'image/webp' });
    assert.equal(
      (await handleParseBriefPostWithDeps(createMultipartRequest({ file: webpFile }), deps)).status,
      200
    );
    assert.equal(capturedInputs[7].inlineFile?.mimeType, 'image/webp');
  });

  test('Next.js route handler exports only runtime=nodejs and POST without non-HTTP helpers', () => {
    const routePath = path.resolve(process.cwd(), 'src/app/api/ai/parse-brief/route.ts');
    const routeSrc = fs.readFileSync(routePath, 'utf8');

    assert.match(routeSrc, /export\s+const\s+runtime\s*=\s*['"]nodejs['"]/);
    assert.match(routeSrc, /export\s+async\s+function\s+POST\b/);
    assert.equal(/\bexport\s+(?:interface|type|const|async\s+function|function)\s+handleParseBriefPostWithDeps\b/.test(routeSrc), false);
    assert.equal(/\bexport\s+(?:interface|type)\s+ParseBriefRouteDeps\b/.test(routeSrc), false);
    assert.ok(routeSrc.includes('@/features/campaigns/lib/handle-parse-brief-post'));
  });
});
