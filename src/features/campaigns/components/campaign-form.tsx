'use client';

import React, { useActionState, useState } from 'react';
import Link from 'next/link';
import { createCampaignAction } from '../actions/campaign-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectMenu } from '@/components/ui/select-menu';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { CampaignStatus } from '@/domain/enums';
import { ArrowLeft } from 'lucide-react';

export function CampaignForm() {
  const [state, formAction, isPending] = useActionState(createCampaignAction, null);
  const [status, setStatus] = useState<string>(CampaignStatus.DRAFT);

  const today = new Date().toISOString().split('T')[0];

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/campaigns">
          <Button variant="ghost" size="sm" className="gap-1.5 text-[var(--cust-muted,#52525b)] hover:text-[var(--cust-fg,#18181b)]">
            <ArrowLeft className="h-4 w-4" />
            Quay lại danh sách
          </Button>
        </Link>
      </div>

      <Card className="border-[var(--cust-border,#e4e4e7)] shadow-[var(--cust-shadow-card)]">
        <CardHeader className="border-b border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/45">
          <CardTitle className="text-xl font-bold text-[var(--cust-fg,#18181b)]">
            Tạo Chiến Dịch Mới
          </CardTitle>
          <CardDescription className="text-xs text-[var(--cust-muted,#52525b)]">
            Khởi tạo chiến dịch kích hoạt thương hiệu để thiết lập danh sách gian hàng và tiêu chí nghiệm thu.
          </CardDescription>
        </CardHeader>

        <form action={formAction}>
          <CardContent className="space-y-5 pt-6">
            {state?.error && (
              <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 border border-rose-200 flex items-start gap-2">
                <span className="font-semibold shrink-0">Lỗi:</span>
                <span>{state.error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="title">
                Tên chiến dịch *
              </label>
              <Input
                id="title"
                name="title"
                required
                placeholder="VD: Summer Activation 2026 — Trưng Bày Đồ Uống"
                className={state?.fieldErrors?.title ? 'border-rose-500 focus-visible:ring-rose-500' : ''}
              />
              {state?.fieldErrors?.title && (
                <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.title[0]}</p>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--cust-border,#e4e4e7)] bg-[var(--cust-surface-2,#f1f1f3)]/55 p-4 space-y-4">
              <h3 className="text-sm font-bold text-[var(--cust-fg,#18181b)]">
                Thông tin công ty / khách hàng
              </h3>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="companyName">
                  Tên công ty *
                </label>
                <Input
                  id="companyName"
                  name="companyName"
                  required
                  placeholder="VD: Công ty TNHH FreshJuice Việt Nam"
                  className={state?.fieldErrors?.companyName ? 'border-rose-500 focus-visible:ring-rose-500' : ''}
                />
                {state?.fieldErrors?.companyName && (
                  <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.companyName[0]}</p>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <Input name="companyTaxCode" placeholder="Mã số thuế" />
                  {state?.fieldErrors?.companyTaxCode && (
                    <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.companyTaxCode[0]}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <Input name="companyContactName" placeholder="Người liên hệ" />
                  {state?.fieldErrors?.companyContactName && (
                    <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.companyContactName[0]}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <Input name="companyContactEmail" type="email" placeholder="Email liên hệ" />
                  {state?.fieldErrors?.companyContactEmail && (
                    <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.companyContactEmail[0]}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <Input name="companyContactPhone" placeholder="Số điện thoại liên hệ" />
                  {state?.fieldErrors?.companyContactPhone && (
                    <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.companyContactPhone[0]}</p>
                  )}
                </div>
              </div>
              <Input name="companyAddress" placeholder="Địa chỉ công ty" />
              {state?.fieldErrors?.companyAddress && (
                <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.companyAddress[0]}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="brandName">
                Thương hiệu / Nhãn hàng *
              </label>
              <Input
                id="brandName"
                name="brandName"
                required
                placeholder="VD: FreshJuice Co. / Samsung / Unilever"
                className={state?.fieldErrors?.brandName ? 'border-rose-500 focus-visible:ring-rose-500' : ''}
              />
              {state?.fieldErrors?.brandName && (
                <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.brandName[0]}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="startDate">
                  Ngày bắt đầu *
                </label>
                <Input
                  id="startDate"
                  name="startDate"
                  type="date"
                  required
                  defaultValue={today}
                  className={state?.fieldErrors?.startDate ? 'border-rose-500 focus-visible:ring-rose-500' : ''}
                />
                {state?.fieldErrors?.startDate && (
                  <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.startDate[0]}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="endDate">
                  Ngày kết thúc *
                </label>
                <Input
                  id="endDate"
                  name="endDate"
                  type="date"
                  required
                  defaultValue={today}
                  className={state?.fieldErrors?.endDate ? 'border-rose-500 focus-visible:ring-rose-500' : ''}
                />
                {state?.fieldErrors?.endDate && (
                  <p className="text-xs text-rose-700 font-medium">{state.fieldErrors.endDate[0]}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="status">
                Trạng thái khởi tạo
              </label>
              <input type="hidden" name="status" value={status} />
              <SelectMenu
                id="status"
                value={status}
                onValueChange={setStatus}
                options={[
                  { value: CampaignStatus.DRAFT, label: 'Bản nháp (Draft)' },
                  { value: CampaignStatus.ACTIVE, label: 'Đang triển khai (Active)' },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase text-[var(--cust-muted,#52525b)]" htmlFor="description">
                Mô tả chi tiết / Yêu cầu chung
              </label>
              <textarea
                id="description"
                name="description"
                rows={3}
                placeholder="Nhập ghi chú quy mô, mục tiêu nghiệm thu hoặc quy định đặc thù của chiến dịch..."
                className="flex w-full rounded-xl border border-[var(--cust-border-strong,#e4e4e7)] bg-white px-3 py-2 text-sm text-[var(--cust-fg,#18181b)] placeholder:text-[var(--cust-muted,#52525b)]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cust-fg,#18181b)]/15"
              />
            </div>
          </CardContent>

          <CardFooter className="flex justify-end gap-2.5 border-t border-[var(--cust-border,#e4e4e7)] pt-4 bg-[var(--cust-surface-2,#f1f1f3)]/35">
            <Link href="/campaigns">
              <Button variant="outline" type="button">Hủy bỏ</Button>
            </Link>
            <Button type="submit" isLoading={isPending}>
              Tạo chiến dịch
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
