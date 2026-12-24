'use client';

import React, { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  getAdminSubscriptionsAction,
  manualUpdateSubscriptionAction,
  batchUpdateSubscriptionsAction,
  getAdminPlanConfigsAction,
} from '@/features/admin/actions/admin-actions';
import type { UserSubItem } from '@/features/admin/queries/admin-queries';
import { SubscriptionPlanTier } from '@/domain/enums';
import { PlanConfig, PLAN_CONFIGS } from '@/domain/entities';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Loader2, CheckCircle2, RotateCcw, FilterX, Layers, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TablePagination } from '@/components/shared/table-pagination';
import { DataTableToolbar } from '@/components/shared/data-table-toolbar';
import { useTranslations } from 'next-intl';

export interface AdminSubscriptionsViewProps {
  initialUsers: UserSubItem[];
  initialPlanConfigs: PlanConfig[];
}

export function AdminSubscriptionsView({
  initialUsers,
  initialPlanConfigs,
}: AdminSubscriptionsViewProps) {
  const t = useTranslations('admin.subscriptions');
  const router = useRouter();
  const [planConfigsOverride, setPlanConfigsOverride] = useState<{
    source: PlanConfig[];
    value: PlanConfig[];
  } | null>(null);
  const [usersOverride, setUsersOverride] = useState<{
    source: UserSubItem[];
    value: UserSubItem[];
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const planConfigs =
    planConfigsOverride && planConfigsOverride.source === initialPlanConfigs
      ? planConfigsOverride.value
      : initialPlanConfigs;
  const users =
    usersOverride && usersOverride.source === initialUsers
      ? usersOverride.value
      : initialUsers;

  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [batchPlan, setBatchPlan] = useState<SubscriptionPlanTier>(SubscriptionPlanTier.STARTER);
  const [batchDays, setBatchDays] = useState<number | ''>(30);

  const [selectedUser, setSelectedUser] = useState<UserSubItem | null>(null);
  const [editPlan, setEditPlan] = useState<SubscriptionPlanTier>(SubscriptionPlanTier.FREE);
  const [daysValid, setDaysValid] = useState<number | ''>(30);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadData = async () => {
    try {
      const [subsData, configsData] = await Promise.all([
        getAdminSubscriptionsAction(),
        getAdminPlanConfigsAction(),
      ]);
      setUsersOverride({ source: initialUsers, value: subsData });
      setPlanConfigsOverride({ source: initialPlanConfigs, value: configsData });
    } catch (err) {
      console.error('Failed to load admin subscription data:', err);
      setPlanConfigsOverride({
        source: initialPlanConfigs,
        value: [
          PLAN_CONFIGS[SubscriptionPlanTier.FREE],
          PLAN_CONFIGS[SubscriptionPlanTier.STARTER],
          PLAN_CONFIGS[SubscriptionPlanTier.PRO],
        ],
      });
    }
  };

  const handleOpenEditUser = (user: UserSubItem) => {
    setSelectedUser(user);
    setEditPlan(user.plan);
    setDaysValid(30);
  };

  const handleSaveUserSub = () => {
    if (!selectedUser) return;
    startTransition(async () => {
      try {
        await manualUpdateSubscriptionAction(
          selectedUser.userId,
          editPlan,
          Number(daysValid) || 30
        );
        const updatedName = selectedUser.fullName;
        setSelectedUser(null);
        showToast(`${t('saveChanges')} — ${updatedName}`);
        await loadData();
        router.refresh();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error updating subscription';
        alert(message);
      }
    });
  };

  const handleSaveBatchSub = () => {
    if (selectedUserIds.length === 0) return;
    startTransition(async () => {
      try {
        await batchUpdateSubscriptionsAction(
          selectedUserIds,
          batchPlan,
          Number(batchDays) || 30
        );
        setIsBatchModalOpen(false);
        const count = selectedUserIds.length;
        setSelectedUserIds([]);
        showToast(t('bulkChangePlan', { count }));
        await loadData();
        router.refresh();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error updating batch subscriptions';
        alert(message);
      }
    });
  };

  const ITEMS_PER_PAGE = 8;
  const [currentPage, setCurrentPage] = useState(1);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterPlan, setFilterPlan] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  const activeFiltersCount =
    (searchQuery.trim() ? 1 : 0) +
    (filterPlan !== 'ALL' ? 1 : 0) +
    (filterStatus !== 'ALL' ? 1 : 0);

  const resetAllFilters = () => {
    setSearchQuery('');
    setFilterPlan('ALL');
    setFilterStatus('ALL');
    setCurrentPage(1);
  };

  const filteredUsers = users.filter((u) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchName = u.fullName.toLowerCase().includes(q);
      const matchEmail = u.email.toLowerCase().includes(q);
      if (!matchName && !matchEmail) return false;
    }
    if (filterPlan !== 'ALL' && u.plan !== filterPlan) return false;
    if (filterStatus !== 'ALL' && u.status !== filterStatus) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / ITEMS_PER_PAGE));
  const paginatedUsers = filteredUsers.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  const allCurrentPageSelected =
    paginatedUsers.length > 0 &&
    paginatedUsers.every((u) => selectedUserIds.includes(u.userId));

  const toggleSelectAllCurrentPage = () => {
    if (allCurrentPageSelected) {
      setSelectedUserIds((prev) =>
        prev.filter((id) => !paginatedUsers.some((u) => u.userId === id))
      );
    } else {
      const newIds = paginatedUsers.map((u) => u.userId);
      setSelectedUserIds((prev) => Array.from(new Set([...prev, ...newIds])));
    }
  };

  const toggleSelectUser = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const getPlanLabel = (plan: SubscriptionPlanTier) => {
    const config = planConfigs.find((p) => p.tier === plan);
    const name = config
      ? config.name
      : plan === SubscriptionPlanTier.PRO
      ? t('tierPro')
      : plan === SubscriptionPlanTier.STARTER
      ? t('tierStarter')
      : t('tierFree');
    return name;
  };

  const renderStatusPill = (status: string) => {
    let label = status;
    if (status === 'ACTIVE') label = t('statusActive');
    else if (status === 'EXPIRED') label = t('statusExpired');
    else if (status === 'PAST_DUE') label = t('statusPastDue');
    else if (status === 'CANCELED') label = t('statusCanceled');

    const isError = status === 'EXPIRED';
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
          isError
            ? 'bg-[var(--ad-error-bg)] text-[var(--ad-error-text)]'
            : 'bg-[var(--ad-neutral-bg)] text-[var(--ad-neutral-fg)]'
        )}
      >
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  };

  const renderCustomCheckbox = (
    checked: boolean,
    onToggle: () => void,
    ariaLabel: string
  ) => (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={onToggle}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg cursor-pointer"
    >
      <span
        className={cn(
          'flex size-4.5 items-center justify-center rounded border transition-colors',
          checked
            ? 'border-[var(--ad-primary)] bg-[var(--ad-primary)] text-[var(--ad-primary-fg)]'
            : 'border-[var(--ad-border-strong)] bg-[var(--ad-surface)]'
        )}
      >
        {checked && <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />}
      </span>
    </button>
  );

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-[var(--ad-primary)] text-[var(--ad-primary-fg)] px-4 py-3 shadow-[var(--ad-shadow-modal)] text-xs sm:text-sm">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ad-fg)]">{t('title')}</h1>
        <span className="text-xs font-medium tabular-nums text-[var(--ad-muted)]">
          {t('totalCustomers', { count: users.length })}
        </span>
      </div>

      {/* Filter Toolbar */}
      <DataTableToolbar
        searchPlaceholder={t('searchPlaceholder')}
        searchValue={searchQuery}
        onSearchChange={(v) => {
          setSearchQuery(v);
          setCurrentPage(1);
        }}
        filters={[
          {
            id: 'plan',
            label: t('filterPlan'),
            value: filterPlan,
            onChange: (v) => {
              setFilterPlan(v);
              setCurrentPage(1);
            },
            options: [
              { value: SubscriptionPlanTier.FREE, label: t('tierFree') },
              { value: SubscriptionPlanTier.STARTER, label: t('tierStarter') },
              { value: SubscriptionPlanTier.PRO, label: t('tierPro') },
            ],
            allLabel: t('allPlans'),
          },
          {
            id: 'status',
            label: t('filterStatus'),
            value: filterStatus,
            onChange: (v) => {
              setFilterStatus(v);
              setCurrentPage(1);
            },
            options: [
              { value: 'ACTIVE', label: t('statusActive') },
              { value: 'EXPIRED', label: t('statusExpired') },
              { value: 'PAST_DUE', label: t('statusPastDue') },
              { value: 'CANCELED', label: t('statusCanceled') },
            ],
            allLabel: t('allStatuses'),
          },
        ]}
        activeFiltersCount={activeFiltersCount}
        onResetFilters={resetAllFilters}
        selectedCount={selectedUserIds.length}
        onClearSelection={() => setSelectedUserIds([])}
        batchActions={
          <button
            type="button"
            onClick={() => setIsBatchModalOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--ad-primary)] px-3.5 text-xs font-medium text-[var(--ad-primary-fg)] hover:bg-[var(--ad-primary-hover)] transition-colors cursor-pointer"
          >
            <Layers className="size-3.5" aria-hidden="true" />
            <span>{t('bulkChangePlan', { count: selectedUserIds.length })}</span>
          </button>
        }
      />

      {/* Desktop Data Table (>= sm) */}
      <div className="hidden sm:block overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--ad-border)] text-xs font-medium text-[var(--ad-muted)]">
                <th className="w-12 px-3 py-3 text-center">
                  {renderCustomCheckbox(
                    allCurrentPageSelected,
                    toggleSelectAllCurrentPage,
                    t('selectAllCurrentPage')
                  )}
                </th>
                <th className="py-3 px-4 min-w-[200px]">{t('colCustomer')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('colPlan')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('colStatus')}</th>
                <th className="py-3 px-4 whitespace-nowrap">{t('colExpiresAt')}</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">{t('colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ad-border)]">
              {paginatedUsers.map((u) => {
                const isSelected = selectedUserIds.includes(u.userId);
                return (
                  <tr
                    key={u.userId}
                    className={cn(isSelected ? 'bg-[var(--ad-tab-selected)]' : undefined)}
                  >
                    <td className="py-2.5 px-3 text-center">
                      {renderCustomCheckbox(
                        isSelected,
                        () => toggleSelectUser(u.userId),
                        t('selectUser', { name: u.fullName })
                      )}
                    </td>
                    <td className="py-3.5 px-4 min-w-0 max-w-[260px]">
                      <p className="truncate font-medium text-[var(--ad-fg)]">{u.fullName}</p>
                      <p
                        className={cn(
                          'truncate text-xs mt-0.5',
                          isSelected ? 'text-[var(--ad-fg)]/75' : 'text-[var(--ad-muted)]'
                        )}
                      >
                        {u.email}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs font-medium text-[var(--ad-fg)]">
                      {getPlanLabel(u.plan)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">{renderStatusPill(u.status)}</td>
                    <td
                      className={cn(
                        'py-3.5 px-4 whitespace-nowrap text-xs tabular-nums',
                        isSelected ? 'text-[var(--ad-fg)]/75' : 'text-[var(--ad-muted)]'
                      )}
                    >
                      {u.expiresAt
                        ? new Date(u.expiresAt).toLocaleDateString('vi-VN')
                        : t('lifetime')}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenEditUser(u)}
                        className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3 text-xs font-medium text-[var(--ad-fg)] transition-colors hover:bg-[var(--ad-btn-hover)]"
                      >
                        {t('changePlan')}
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-16 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <FilterX className="size-8 text-[var(--ad-muted)]" aria-hidden="true" />
                      <p className="text-sm font-semibold text-[var(--ad-fg)]">
                        {t('noCustomersFound')}
                      </p>
                      <p className="text-xs text-[var(--ad-muted)] max-w-sm">
                        {t('noCustomersHelp')}
                      </p>
                      {activeFiltersCount > 0 && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-3 text-xs font-medium text-[var(--ad-fg)] hover:bg-[var(--ad-btn-hover)] cursor-pointer"
                        >
                          <RotateCcw className="size-3.5" aria-hidden="true" />
                          <span>{t('clearAllFilters', { count: activeFiltersCount })}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          variant="neutral"
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredUsers.length}
          itemsPerPage={ITEMS_PER_PAGE}
          onPageChange={setCurrentPage}
          itemName={t('itemName')}
        />
      </div>

      {/* Mobile Stacked List (< sm) */}
      <div className="sm:hidden overflow-hidden rounded-2xl border border-[var(--ad-border)] bg-[var(--ad-surface)] divide-y divide-[var(--ad-border)]">
        {paginatedUsers.map((u) => {
          const isSelected = selectedUserIds.includes(u.userId);
          return (
            <div
              key={u.userId}
              className={cn(
                'p-4 space-y-2.5',
                isSelected ? 'bg-[var(--ad-tab-selected)]' : undefined
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  {renderCustomCheckbox(
                    isSelected,
                    () => toggleSelectUser(u.userId),
                    t('selectUser', { name: u.fullName })
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--ad-fg)]">{u.fullName}</p>
                    <p
                      className={cn(
                        'truncate text-xs',
                        isSelected ? 'text-[var(--ad-fg)]/75' : 'text-[var(--ad-muted)]'
                      )}
                    >
                      {u.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenEditUser(u)}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-lg border border-[var(--ad-border-strong)] bg-[var(--ad-surface)] px-2.5 text-xs font-medium text-[var(--ad-fg)] hover:bg-[var(--ad-btn-hover)]"
                >
                  {t('changePlan')}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 pl-10">
                <span className="text-xs font-medium text-[var(--ad-fg)]">
                  {getPlanLabel(u.plan)}
                </span>
                {renderStatusPill(u.status)}
              </div>
            </div>
          );
        })}

        {filteredUsers.length === 0 && (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--ad-fg)]">{t('noCustomersFound')}</p>
            <p className="text-xs text-[var(--ad-muted)]">{t('noCustomersHelp')}</p>
          </div>
        )}

        <TablePagination
          variant="neutral"
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={filteredUsers.length}
          itemsPerPage={ITEMS_PER_PAGE}
          onPageChange={setCurrentPage}
          itemName={t('itemName')}
        />
      </div>

      {/* MODAL 1: Single User Edit Plan */}
      {selectedUser && (
        <Dialog open={!!selectedUser} onOpenChange={() => setSelectedUser(null)}>
          <DialogContent className="sm:max-w-md rounded-2xl border border-[var(--ad-border,#f0f0f3)] bg-white p-6">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-[#2c2c2c]">
                {t('dialogSingleTitle')}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#6e6e73] mt-1">
                {t('dialogSingleCustomer', {
                  name: selectedUser.fullName,
                  email: selectedUser.email,
                })}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div>
                <label className="text-xs font-medium text-[#2c2c2c] block mb-2">
                  {t('dialogSingleSelectPlan')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {planConfigs.map((p) => {
                    const selected = editPlan === p.tier;
                    return (
                      <button
                        key={p.tier}
                        type="button"
                        onClick={() => setEditPlan(p.tier)}
                        className={cn(
                          'p-3 rounded-xl border text-xs text-center transition-colors cursor-pointer',
                          selected
                            ? 'border-[#181818] bg-[#f4f4f6] text-[#181818] font-semibold'
                            : 'border-[#e4e4e7] bg-white text-[#2c2c2c] hover:bg-[#f8f8fa] font-medium'
                        )}
                      >
                        <div>{p.name}</div>
                        <div className="text-[11px] text-[#6e6e73] font-normal mt-0.5">
                          {t('campaignCount', { count: p.maxActiveCampaigns })}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {editPlan !== SubscriptionPlanTier.FREE && (
                <div>
                  <label className="text-xs font-medium text-[#2c2c2c] block mb-1.5">
                    {t('validDays')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={daysValid}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDaysValid(val === '' ? '' : parseInt(val, 10));
                    }}
                    className="h-10 w-full rounded-xl border border-[#e4e4e7] bg-white px-3.5 text-sm text-[#2c2c2c] outline-hidden focus:border-[#181818] focus:ring-2 focus:ring-black/10"
                  />
                  <p className="text-[11px] text-[#6e6e73] mt-1.5">
                    {t('autoExpireNotice', { days: daysValid || 0 })}
                  </p>
                </div>
              )}
            </div>

            <DialogFooter className="flex sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-[#e4e4e7] bg-white px-4 text-sm font-medium text-[#2c2c2c] hover:bg-[#f1f1f3] transition-colors cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleSaveUserSub}
                disabled={isPending}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#181818] px-4 text-sm font-medium text-white hover:bg-[#3f3f46] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                <span>{t('saveChanges')}</span>
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* MODAL 2: Batch Edit Subscriptions */}
      {isBatchModalOpen && (
        <Dialog open={isBatchModalOpen} onOpenChange={setIsBatchModalOpen}>
          <DialogContent className="sm:max-w-md rounded-2xl border border-[#f0f0f3] bg-white p-6">
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-[#2c2c2c]">
                {t('dialogBatchTitle')}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#6e6e73] mt-1">
                {t('dialogBatchDesc', { count: selectedUserIds.length })}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div>
                <label className="text-xs font-medium text-[#2c2c2c] block mb-2">
                  {t('batchPlanLabel')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {planConfigs.map((p) => {
                    const selected = batchPlan === p.tier;
                    return (
                      <button
                        key={p.tier}
                        type="button"
                        onClick={() => setBatchPlan(p.tier)}
                        className={cn(
                          'p-3 rounded-xl border text-xs text-center transition-colors cursor-pointer',
                          selected
                            ? 'border-[#181818] bg-[#f4f4f6] text-[#181818] font-semibold'
                            : 'border-[#e4e4e7] bg-white text-[#2c2c2c] hover:bg-[#f8f8fa] font-medium'
                        )}
                      >
                        <div>{p.name}</div>
                        <div className="text-[11px] text-[#6e6e73] font-normal mt-0.5">
                          {t('campaignCount', { count: p.maxActiveCampaigns })}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {batchPlan !== SubscriptionPlanTier.FREE && (
                <div>
                  <label className="text-xs font-medium text-[#2c2c2c] block mb-1.5">
                    {t('validDays')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={batchDays}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBatchDays(val === '' ? '' : parseInt(val, 10));
                    }}
                    className="h-10 w-full rounded-xl border border-[#e4e4e7] bg-white px-3.5 text-sm text-[#2c2c2c] outline-hidden focus:border-[#181818] focus:ring-2 focus:ring-black/10"
                  />
                  <p className="text-[11px] text-[#6e6e73] mt-1.5">
                    {t('batchExpireNotice', {
                      count: selectedUserIds.length,
                      days: batchDays || 0,
                    })}
                  </p>
                </div>
              )}
            </div>

            <DialogFooter className="flex sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBatchModalOpen(false)}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-[#e4e4e7] bg-white px-4 text-sm font-medium text-[#2c2c2c] hover:bg-[#f1f1f3] transition-colors cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleSaveBatchSub}
                disabled={isPending}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#181818] px-4 text-sm font-medium text-white hover:bg-[#3f3f46] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                <span>{t('confirmBatch', { count: selectedUserIds.length })}</span>
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
