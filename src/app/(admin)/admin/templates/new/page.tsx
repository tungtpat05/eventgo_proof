'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTranslations, useLocale } from 'next-intl';
import { createChecklistTemplateAction } from '@/features/admin/actions/admin-actions';
import { ChecklistCategory } from '@/domain/enums';
import { ArrowLeft, Plus, Trash2, Loader2, Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FormItem {
  id: string;
  title: string;
  description: string;
  category: ChecklistCategory;
  isRequired: boolean;
}

const CATEGORY_OPTIONS: ChecklistCategory[] = [
  ChecklistCategory.STRUCTURE,
  ChecklistCategory.BRANDING,
  ChecklistCategory.POSM,
  ChecklistCategory.STAFFING,
  ChecklistCategory.CONDITION,
  ChecklistCategory.OTHER,
];

export default function NewTemplatePage() {
  const router = useRouter();
  const t = useTranslations('admin.templates');
  const locale = useLocale();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ChecklistCategory>(ChecklistCategory.OTHER);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [items, setItems] = useState<FormItem[]>(() =>
    locale === 'en'
      ? [
          {
            id: '1',
            title: 'Booth structure & display check',
            description: 'Take photos of front and both sides of the booth',
            category: ChecklistCategory.STRUCTURE,
            isRequired: true,
          },
          {
            id: '2',
            title: 'Logo & POSM items check',
            description: 'Close-up of brand logo, standees and gifts',
            category: ChecklistCategory.BRANDING,
            isRequired: true,
          },
          {
            id: '3',
            title: 'Staffing & uniform check',
            description: 'Photo of on-duty PG/PB in proper uniform',
            category: ChecklistCategory.STAFFING,
            isRequired: true,
          },
        ]
      : [
          {
            id: '1',
            title: 'Kiểm tra quầy kệ & kết cấu gian hàng',
            description: 'Chụp toàn cảnh mặt trước và 2 bên hông gian hàng',
            category: ChecklistCategory.STRUCTURE,
            isRequired: true,
          },
          {
            id: '2',
            title: 'Kiểm tra Logo & Vật phẩm POSM',
            description: 'Chụp cận cảnh logo nhãn hàng, standee và quà tặng',
            category: ChecklistCategory.BRANDING,
            isRequired: true,
          },
          {
            id: '3',
            title: 'Kiểm tra Nhân sự PG & Đồng phục',
            description: 'Chụp nhân viên PG/PB có mặt tại quầy đúng đồng phục',
            category: ChecklistCategory.STAFFING,
            isRequired: true,
          },
        ]
  );
  const [isPending, startTransition] = useTransition();

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        title: '',
        description: '',
        category: ChecklistCategory.OTHER,
        isRequired: true,
      },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleItemChange = (
    id: string,
    field: keyof FormItem,
    value: string | boolean | ChecklistCategory
  ) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      alert(t('alertFillNameCode'));
      return;
    }

    const validItems = items.filter((i) => i.title.trim().length > 0);
    if (validItems.length === 0) {
      alert(t('alertMinOneCriteria'));
      return;
    }

    startTransition(async () => {
      try {
        await createChecklistTemplateAction({
          name: name.trim(),
          code: code.trim(),
          description: description.trim(),
          category,
          items: validItems.map((i) => ({
            title: i.title.trim(),
            description: i.description.trim() || undefined,
            category: i.category,
            isRequired: i.isRequired,
          })),
        });
        router.push('/admin/templates');
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Error creating template');
      }
    });
  };

  const renderCategorySelect = (
    menuId: string,
    value: ChecklistCategory,
    onSelect: (next: ChecklistCategory) => void
  ) => {
    const isOpen = openMenu === menuId;
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpenMenu((prev) => (prev === menuId ? null : menuId))}
          aria-expanded={isOpen}
          className={cn(
            'flex h-10 w-full items-center justify-between rounded-xl border bg-[var(--ad-surface)] px-3.5 text-sm text-[var(--ad-fg)] cursor-pointer',
            isOpen
              ? 'border-[var(--ad-border-focus)] ring-2 ring-[var(--ad-ring-focus)]'
              : 'border-[var(--ad-border-strong)]'
          )}
        >
          <span>{value}</span>
          <ChevronDown className="size-4 text-[var(--ad-muted)]" aria-hidden="true" />
        </button>

        {isOpen && (
          <div className="absolute left-0 top-11 z-40 w-full rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface-overlay)] p-1 shadow-[var(--ad-shadow-popover)]">
            {CATEGORY_OPTIONS.map((opt) => {
              const selected = opt === value;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onSelect(opt);
                    setOpenMenu(null);
                  }}
                  className={cn(
                    'flex h-9 w-full items-center justify-between rounded-xl px-3 text-xs font-mono hover:bg-[var(--ad-item-hover)] cursor-pointer',
                    selected ? 'font-semibold text-[var(--ad-fg)]' : 'text-[var(--ad-fg)]/80'
                  )}
                >
                  <span>{opt}</span>
                  {selected && <Check className="size-3.5" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-3xl space-y-6 pb-12">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/admin/templates"
          className="inline-flex h-8 items-center gap-1.5 text-xs font-medium text-[var(--ad-muted)] hover:text-[var(--ad-fg)]"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>{t('backToTemplates')}</span>
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Basic Info */}
        <section className="rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--ad-muted)]">
            {t('step1Title')}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-[var(--ad-fg)] block mb-1.5">
                {t('templateName')} <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                placeholder={
                  locale === 'en'
                    ? 'e.g. Supermarket Activation Inspection'
                    : 'Ví dụ: Kiểm tra Activation Siêu Thị'
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3.5 text-sm text-[var(--ad-fg)] outline-hidden focus:border-[var(--ad-border-focus)] focus:ring-2 focus:ring-[var(--ad-ring-focus)]"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[var(--ad-fg)] block mb-1.5">
                {t('templateCode')} <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="TPL_SUPERMARKET_STD"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="h-10 w-full rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3.5 text-sm font-mono text-[var(--ad-fg)] outline-hidden focus:border-[var(--ad-border-focus)] focus:ring-2 focus:ring-[var(--ad-ring-focus)]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[var(--ad-fg)] block mb-1.5">
              {t('mainCategory')}
            </label>
            {renderCategorySelect('main-category', category, setCategory)}
          </div>

          <div>
            <label className="text-xs font-medium text-[var(--ad-fg)] block mb-1.5">
              {t('purposeDesc')}
            </label>
            <textarea
              rows={2}
              placeholder={
                locale === 'en'
                  ? 'Standard criteria for MT activation booths...'
                  : 'Bộ tiêu chí áp dụng cho các booth activation...'
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] p-3 text-sm text-[var(--ad-fg)] outline-hidden focus:border-[var(--ad-border-focus)] focus:ring-2 focus:ring-[var(--ad-ring-focus)]"
            />
          </div>
        </section>

        {/* Step 2: Criteria Items */}
        <section className="rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--ad-muted)]">
              {t('step2Title', { count: items.length })}
            </h2>
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3 text-xs font-medium text-[var(--ad-fg)] hover:bg-[var(--ad-btn-hover)] cursor-pointer"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>{t('addCriteria')}</span>
            </button>
          </div>

          <div className="space-y-3">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--ad-border)] bg-[var(--ad-bg)]/50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--ad-fg)]">
                    {t('criteriaNumber', { num: idx + 1 })}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="inline-flex size-7 items-center justify-center rounded-lg text-[var(--ad-muted)] transition-colors hover:bg-[var(--ad-danger-bg)] hover:text-[var(--ad-danger)] cursor-pointer"
                      aria-label={t('criteriaNumber', { num: idx + 1 })}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-medium text-[var(--ad-muted)] block mb-1">
                      {t('criteriaTitle')} <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={item.title}
                      onChange={(e) => handleItemChange(item.id, 'title', e.target.value)}
                      className="h-10 w-full rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3 text-xs text-[var(--ad-fg)] outline-hidden focus:border-[var(--ad-border-focus)] focus:ring-2 focus:ring-[var(--ad-ring-focus)]"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-[var(--ad-muted)] block mb-1">
                      {t('category')}
                    </label>
                    {renderCategorySelect(`item-cat-${item.id}`, item.category, (val) =>
                      handleItemChange(item.id, 'category', val)
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-[var(--ad-muted)] block mb-1">
                    {t('evidenceGuide')}
                  </label>
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) => handleItemChange(item.id, 'description', e.target.value)}
                    className="h-10 w-full rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3 text-xs text-[var(--ad-fg)] outline-hidden focus:border-[var(--ad-border-focus)] focus:ring-2 focus:ring-[var(--ad-ring-focus)]"
                  />
                </div>

                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.isRequired}
                  onClick={() => handleItemChange(item.id, 'isRequired', !item.isRequired)}
                  className="inline-flex items-center gap-2 text-xs text-[var(--ad-fg)] cursor-pointer select-none"
                >
                  <span
                    className={cn(
                      'flex size-4 items-center justify-center rounded border transition-colors',
                      item.isRequired
                        ? 'border-[var(--ad-primary)] bg-[var(--ad-primary)] text-[var(--ad-primary-fg)]'
                        : 'border-[var(--ad-border-strong)] bg-[var(--ad-surface)]'
                    )}
                  >
                    {item.isRequired && <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />}
                  </span>
                  <span>{t('requiredAcceptance')}</span>
                </button>
              </div>
            ))}
          </div>
        </section>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Link
            href="/admin/templates"
            className="inline-flex h-10 items-center justify-center rounded-xl border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-4 text-sm font-medium text-[var(--ad-fg)] hover:bg-[var(--ad-btn-hover)] transition-colors"
          >
            {t('cancel')}
          </Link>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--ad-primary)] px-4 text-sm font-medium text-[var(--ad-primary-fg)] hover:bg-[var(--ad-primary-hover)] transition-colors cursor-pointer disabled:opacity-50"
          >
            {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            <span>{t('saveTemplate')}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
