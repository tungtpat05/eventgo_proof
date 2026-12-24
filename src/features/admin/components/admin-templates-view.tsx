'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import {
  getChecklistTemplatesAction,
  deleteChecklistTemplateAction,
} from '@/features/admin/actions/admin-actions';
import type { ChecklistTemplateWithItems } from '@/features/admin/queries/admin-queries';
import { formatDate } from '@/lib/utils';
import { Plus, Trash2, Check, Layers } from 'lucide-react';

export interface AdminTemplatesViewProps {
  initialTemplates: ChecklistTemplateWithItems[];
}

export function AdminTemplatesView({ initialTemplates }: AdminTemplatesViewProps) {
  const t = useTranslations('admin.templates');
  const locale = useLocale();
  const router = useRouter();

  const [templatesOverride, setTemplatesOverride] = useState<{
    source: ChecklistTemplateWithItems[];
    value: ChecklistTemplateWithItems[];
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const templates =
    templatesOverride && templatesOverride.source === initialTemplates
      ? templatesOverride.value
      : initialTemplates;

  const loadData = async () => {
    try {
      const data = await getChecklistTemplatesAction();
      setTemplatesOverride({ source: initialTemplates, value: data });
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = (id: string, name: string) => {
    if (!confirm(t('deleteConfirm', { name }))) return;
    startTransition(async () => {
      try {
        await deleteChecklistTemplateAction(id);
        await loadData();
        router.refresh();
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Error deleting template');
      }
    });
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ad-fg)]">{t('title')}</h1>
        {templates.length > 0 && (
          <Link
            href="/admin/templates/new"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[var(--ad-primary)] px-4 text-sm font-medium text-[var(--ad-primary-fg)] transition-colors duration-75 hover:bg-[var(--ad-primary-hover)]"
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            <span>{t('createNew')}</span>
          </Link>
        )}
      </div>

      {/* Templates Grid or Empty State */}
      {templates.length === 0 ? (
        <div className="rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] p-10 text-center space-y-3">
          <Layers className="size-10 text-[var(--ad-muted)] mx-auto" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--ad-fg)]">{t('emptyTitle')}</p>
          <p className="text-xs text-[var(--ad-muted)] max-w-sm mx-auto">{t('emptyDesc')}</p>
          <Link
            href="/admin/templates/new"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--ad-primary)] px-4 text-sm font-medium text-[var(--ad-primary-fg)] hover:bg-[var(--ad-primary-hover)] mt-2"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>{t('createFirst')}</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {templates.map((tpl) => (
            <section
              key={tpl.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] p-5 space-y-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-xs text-[var(--ad-muted)]">{tpl.code}</span>
                    <h2 className="mt-0.5 text-base font-semibold text-[var(--ad-fg)]">
                      {tpl.name}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(tpl.id, tpl.name)}
                    disabled={isPending}
                    aria-label={t('deleteConfirm', { name: tpl.name })}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--ad-muted)] transition-colors hover:bg-[var(--ad-danger-bg)] hover:text-[var(--ad-danger)] cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>

                {tpl.description && (
                  <p className="mt-1.5 text-xs text-pretty text-[var(--ad-muted)]">
                    {tpl.description}
                  </p>
                )}

                <ul className="mt-4 space-y-1.5 border-t border-[var(--ad-border)] pt-3 text-xs text-[var(--ad-fg)]">
                  {tpl.items.slice(0, 4).map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <Check className="size-3.5 shrink-0 text-[var(--ad-muted)]" aria-hidden="true" />
                        <span className="truncate">{item.title}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--ad-muted)]">
                        {item.category}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center justify-between border-t border-[var(--ad-border)] pt-3 text-xs text-[var(--ad-muted)]">
                <span>{t('criteriaUnit', { count: tpl.items.length })}</span>
                <span>{t('createdAtLabel', { date: formatDate(tpl.created_at, locale) })}</span>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
