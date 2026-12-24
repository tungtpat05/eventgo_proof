'use client';

import React, { useState, useActionState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import { parseExcelFileAction, confirmImportAction } from '../actions/location-actions';
import { serializeValidImportRows } from '../lib/import-preview-utils';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import {
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Loader2,
  FileCheck2,
  Download,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

interface ImportModalProps {
  campaignId: string;
}

interface ImportSuccessSummary {
  count: number;
  createdLocations: number;
  reusedLocations: number;
  createdBooths: number;
  skippedBooths: number;
}

export function LocationImportView({ campaignId }: ImportModalProps) {
  const router = useRouter();
  const t = useTranslations('locations.import');
  const tErrors = useTranslations('errors');
  const [previewState, formAction, isParsing] = useActionState(parseExcelFileAction, null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<ImportSuccessSummary | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        [t('thName')]: t('sampleLocName'),
        [t('thAddress')]: t('sampleAddress'),
        [t('thCity')]: t('sampleCity'),
        [t('thBooth')]: t('sampleBooth1'),
        [t('thDeadline')]: t('sampleDeadline1'),
      },
      {
        [t('thName')]: t('sampleLocName'),
        [t('thAddress')]: t('sampleAddress'),
        [t('thCity')]: t('sampleCity'),
        [t('thBooth')]: t('sampleBooth2'),
        [t('thDeadline')]: t('sampleDeadline2'),
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, t('templateSheetName'));
    XLSX.writeFile(workbook, t('templateFileName'));
  };

  const handleConfirmImport = async () => {
    const rowsJson = serializeValidImportRows(previewState);
    if (!rowsJson) return;
    setIsSubmitting(true);
    setSubmitError(null);

    const res = await confirmImportAction(campaignId, rowsJson);
    setIsSubmitting(false);

    if (res.error) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (res.errorCode && tErrors.has(res.errorCode as any)) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setSubmitError(tErrors(res.errorCode as any));
      } else {
        setSubmitError(res.error);
      }
    } else {
      setSubmitSuccess({
        count: res.count ?? 0,
        createdLocations: res.createdLocations ?? 0,
        reusedLocations: res.reusedLocations ?? 0,
        createdBooths: res.createdBooths ?? 0,
        skippedBooths: res.skippedBooths ?? 0,
      });
      setTimeout(() => {
        router.push(`/locations?campaignId=${campaignId}`);
      }, 1500);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)]">
        <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--cust-brand-tile,#e2f051)] text-[var(--cust-brand-ink,#18181b)] shrink-0">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-xl font-bold text-[var(--cust-fg,#18181b)]">
                  {t('importTitle')}
                </CardTitle>
                <CardDescription className="text-xs text-[var(--cust-muted,#52525b)]">
                  {t('importDesc')}
                </CardDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
              className="shrink-0"
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {t('downloadTemplate')}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 pt-6">
          {submitSuccess !== null ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
              <h4 className="text-base font-bold text-emerald-950">{t('successTitle')}</h4>
              <p className="text-sm text-emerald-800">
                {t('successBreakdown', {
                  createdLocations: submitSuccess.createdLocations,
                  reusedLocations: submitSuccess.reusedLocations,
                  createdBooths: submitSuccess.createdBooths,
                  skippedBooths: submitSuccess.skippedBooths,
                })}
              </p>
              <p className="text-xs text-emerald-700">{t('redirecting')}</p>
            </div>
          ) : (
            <>
              {submitError && (
                <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 border border-rose-200">
                  {submitError}
                </div>
              )}

              {previewState?.error && (
                <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 border border-rose-200">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {previewState.errorCode && tErrors.has(previewState.errorCode as any)
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ? tErrors(previewState.errorCode as any)
                    : previewState.error}
                </div>
              )}

              <form action={formAction} className="space-y-4">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-2xl border-2 border-dashed border-[var(--cust-border-strong,#e4e4e7)] p-6 text-center hover:border-[var(--cust-fg,#18181b)]/40 transition-colors bg-[var(--cust-surface-2,#f1f1f3)]/45 cursor-pointer"
                >
                  <UploadCloud className="mx-auto h-9 w-9 text-[var(--cust-muted,#52525b)] mb-2" />
                  <p className="text-sm font-semibold text-[var(--cust-fg,#18181b)]">{t('chooseFile')}</p>
                  <p className="text-xs text-[var(--cust-muted,#52525b)] mt-0.5 mb-4">{t('fileSupport')}</p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    name="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      setSelectedFileName(f ? f.name : null);
                    }}
                    className="sr-only"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                  >
                    {selectedFileName ? (
                      <span className="inline-flex items-center gap-1.5">
                        <FileCheck2 className="h-3.5 w-3.5 text-emerald-700" />
                        <span className="max-w-[240px] truncate">{selectedFileName}</span>
                      </span>
                    ) : (
                      t('chooseFile')
                    )}
                  </Button>
                </div>

                <Button type="submit" className="w-full h-10" isLoading={isParsing} disabled={!selectedFileName || isParsing}>
                  {t('btnParse')}
                </Button>
              </form>

              {previewState?.validCount !== undefined && (
                <div className="space-y-4 pt-4 border-t border-[var(--cust-border,#e4e4e7)]">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-emerald-700 font-semibold">
                      <CheckCircle2 className="h-4 w-4" />
                      {t('validRows', { count: previewState.validCount })}
                    </span>
                    {previewState.errorCount! > 0 && (
                      <span className="flex items-center gap-1.5 text-rose-700 font-semibold">
                        <AlertTriangle className="h-4 w-4" />
                        {t('invalidRows', { count: previewState.errorCount || 0 })}
                      </span>
                    )}
                  </div>

                  {previewState.errorDetails && previewState.errorDetails.length > 0 && (
                    <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800 border border-rose-200 space-y-1 max-h-40 overflow-y-auto">
                      <p className="font-bold">{t('errorDetailsTitle')}</p>
                      {previewState.errorDetails.map((err, i) => {
                        let errorMessage = err.message;
                        if (err.code === 'INVALID_DEADLINE') {
                          errorMessage = t('errorInvalidDeadline', { value: err.value ?? '' });
                        } else if (err.code === 'EMPTY_WORKBOOK') {
                          errorMessage = t('errorEmptyWorkbook');
                        } else if (err.code === 'EMPTY_SHEET') {
                          errorMessage = t('errorEmptySheet');
                        } else if (err.code === 'MISSING_REQUIRED_FIELDS' && err.fields?.length) {
                          const fieldLabelMap = {
                            name: t('thName'),
                            address: t('thAddress'),
                            city: t('thCity'),
                          };
                          errorMessage = t('errorMissingFields', {
                            fields: err.fields.map((field) => fieldLabelMap[field]).join(', '),
                          });
                        }

                        return (
                          <div key={i}>
                            {err.row > 0
                              ? t('errorRowItem', {
                                  row: err.row,
                                  message: errorMessage,
                                })
                              : errorMessage}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {previewState.previewRows && previewState.previewRows.length > 0 && (
                    <div className="space-y-2">
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]">
                          {t('previewHeading', { count: previewState.previewRows.length })}
                        </p>
                        {previewState.validCount > previewState.previewRows.length && (
                          <p className="text-xs text-[var(--cust-muted,#52525b)]">
                            {t('previewLimitNote', {
                              shown: previewState.previewRows.length,
                              total: previewState.validCount,
                            })}
                          </p>
                        )}
                      </div>
                      <div className="rounded-xl border border-[var(--cust-border,#e4e4e7)] overflow-x-auto text-xs">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-[var(--cust-surface-2,#f1f1f3)] border-b border-[var(--cust-border,#e4e4e7)] text-[var(--cust-fg,#18181b)]">
                            <tr>
                              <th className="p-2.5 font-semibold whitespace-nowrap">{t('thName')}</th>
                              <th className="p-2.5 font-semibold whitespace-nowrap">{t('thAddress')}</th>
                              <th className="p-2.5 font-semibold whitespace-nowrap">{t('thCity')}</th>
                              <th className="p-2.5 font-semibold whitespace-nowrap">{t('thBooth')}</th>
                              <th className="p-2.5 font-semibold whitespace-nowrap">{t('thDeadline')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--cust-border,#e4e4e7)]">
                            {previewState.previewRows.map((r, i) => (
                              <tr key={i} className="hover:bg-[var(--cust-hover,#f0f0f3)]/40">
                                <td className="p-2.5 font-medium text-[var(--cust-fg,#18181b)]">{r.name}</td>
                                <td className="p-2.5 text-[var(--cust-muted,#52525b)]">{r.address}</td>
                                <td className="p-2.5 text-[var(--cust-muted,#52525b)]">{r.city}</td>
                                <td className="p-2.5 text-[var(--cust-muted,#52525b)]">{r.boothName || '—'}</td>
                                <td className="p-2.5 text-[var(--cust-muted,#52525b)] whitespace-nowrap">{r.deadline || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <Button
                        type="button"
                        onClick={handleConfirmImport}
                        disabled={isSubmitting || previewState.validCount === 0}
                        className="w-full mt-3 h-10 bg-emerald-700 hover:bg-emerald-800 text-white"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            {t('saving')}
                          </>
                        ) : (
                          t('btnConfirm', { count: previewState.validCount })
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
