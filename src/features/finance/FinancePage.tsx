import React, { useState, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { db } from '@/db/nemoDb';
import {
  atomicUpdateFinancialProfile,
  atomicAddCommitment,
  atomicUpdateCommitment,
  atomicToggleCommitmentPaid,
  atomicDeleteCommitment,
  atomicAddDebt,
  atomicRecordDebtPayment,
  atomicUpdateDebt,
  atomicUpdateDebtPayment,
  atomicDeleteDebtPayment,
  atomicDeleteDebt,
  atomicAddIncomeItem,
  atomicDeleteIncomeItem,
} from '@/db/operations';
import { formatRM, calculateSafeToSpend, getLocalYearMonth } from './financeUtils';
import { FinancialProfileModal } from './FinancialProfileModal';
import { IncomeStreamsCard } from './IncomeStreamsCard';
import { MonthlyCommitmentsCard } from './MonthlyCommitmentsCard';
import { DebtsManagerCard } from './DebtsManagerCard';
import { PageHeading } from '@/components/ui/PageHeading';
import { useReducedMotion } from '@/design/useReducedMotion';
import {
  Wallet,
  CreditCard,
  CalendarDays,
  LayoutGrid,
  ShieldCheck,
  Settings2,
} from 'lucide-react';

gsap.registerPlugin(useGSAP);

type FinanceTab = 'all' | 'incomes' | 'commitments' | 'debts';

export const FinancePage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<FinanceTab>('all');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  // Reactive Dexie queries
  const profiles = useLiveQuery(() => db.financialProfiles.toArray(), []) ?? [];
  const incomeItems = useLiveQuery(() => db.incomeItems.toArray(), []) ?? [];
  const commitments = useLiveQuery(() => db.financialCommitments.toArray(), []) ?? [];
  const debts = useLiveQuery(() => db.debts.toArray(), []) ?? [];
  const debtPayments = useLiveQuery(() => db.debtPayments.toArray(), []) ?? [];
  const monthlyRoadmaps = useLiveQuery(() => db.monthlyRoadmaps.toArray(), []) ?? [];

  const profile = profiles[0] ?? null;

  // Monthly income: calculate from itemized streams if provided, otherwise fallback to baseline profile income
  const currentMonthPrefix = getLocalYearMonth();
  const totalItemizedRecurring = incomeItems.filter((i) => i.isRecurring).reduce((sum, i) => sum + (i.amount || 0), 0);
  const totalItemizedOneOffThisMonth = incomeItems
    .filter((i) => !i.isRecurring && (!i.dateReceived || i.dateReceived.startsWith(currentMonthPrefix)))
    .reduce((sum, i) => sum + (i.amount || 0), 0);
  const totalItemizedIncome = totalItemizedRecurring + totalItemizedOneOffThisMonth;
  const monthlyIncome = totalItemizedIncome > 0 ? totalItemizedIncome : (profile?.monthlyIncomeNet ?? 0);

  // Safe-to-Spend calculations
  const {
    safeToSpend,
    totalCommitments,
    totalDebtInstallments,
    safeToSpendRatio,
    status: cashFlowStatus,
  } = calculateSafeToSpend(monthlyIncome, commitments, debts);

  const commitmentsRatio = monthlyIncome > 0
    ? Math.min(100, Math.round((totalCommitments / monthlyIncome) * 100))
    : 0;

  const debtRatio = monthlyIncome > 0
    ? Math.min(100, Math.round((totalDebtInstallments / monthlyIncome) * 100))
    : 0;

  // Staggered GSAP entrance animation
  useGSAP(
    () => {
      if (reducedMotion || !containerRef.current) return;
      gsap.fromTo(
        '.finance-card-anim',
        { opacity: 0, y: 16, scale: 0.98 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.45,
          stagger: 0.08,
          ease: 'power3.out',
        }
      );
    },
    { scope: containerRef, dependencies: [activeTab, reducedMotion] }
  );

  return (
    <div ref={containerRef} className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Page Heading & High-Level Stats */}
      <PageHeading
        title="Finance"
        stats={[
          { label: 'Income', value: Math.round(monthlyIncome), icon: Wallet },
          { label: 'Commitments', value: Math.round(totalCommitments), icon: CalendarDays },
          { label: 'Debts', value: Math.round(totalDebtInstallments), icon: CreditCard },
          {
            label: 'Safe-to-Spend',
            value: Math.round(safeToSpend),
            icon: ShieldCheck,
            note: `${safeToSpendRatio}% buffer`,
          },
        ]}
      />

      {/* Minimalist Cash Flow Bar */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#0c1527]/80 backdrop-blur-xl px-5 py-3.5 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex-1 space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-content-primary">Cash Flow</span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wide ${
                  cashFlowStatus === 'healthy'
                    ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                    : cashFlowStatus === 'caution'
                    ? 'bg-amber-500/15 border-amber-400/30 text-amber-300'
                    : 'bg-rose-500/15 border-rose-400/30 text-rose-300'
                }`}
              >
                {cashFlowStatus === 'healthy'
                  ? 'Healthy'
                  : cashFlowStatus === 'caution'
                  ? 'Tight'
                  : 'Deficit'}
              </span>
            </div>
            <span className="font-mono text-content-secondary">
              {monthlyIncome > 0
                ? `${formatRM(safeToSpend)} baki daripada ${formatRM(monthlyIncome)}`
                : 'Belum tetapkan gaji'}
            </span>
          </div>

          {monthlyIncome > 0 && (
            <div className="w-full h-2 rounded-full bg-black/40 overflow-hidden flex border border-white/[0.08]">
              <div
                className="bg-amber-400 transition-all duration-500"
                style={{ width: `${commitmentsRatio}%` }}
                title={`Commitments: ${formatRM(totalCommitments)} (${commitmentsRatio}%)`}
              />
              <div
                className="bg-rose-400 transition-all duration-500"
                style={{ width: `${debtRatio}%` }}
                title={`Debts: ${formatRM(totalDebtInstallments)} (${debtRatio}%)`}
              />
              <div
                className="bg-emerald-400 transition-all duration-500"
                style={{ width: `${Math.min(100, safeToSpendRatio)}%` }}
                title={`Safe-to-Spend: ${formatRM(safeToSpend)} (${safeToSpendRatio}%)`}
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsProfileModalOpen(true)}
          className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-content-primary text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 shrink-0 self-end sm:self-center"
        >
          <Settings2 className="w-3.5 h-3.5 text-cyan-400" />
          <span>Tetapan Gaji</span>
        </button>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {[
          { key: 'all', label: 'Overview & All', icon: LayoutGrid },
          { key: 'incomes', label: `Income Streams (${incomeItems.length})`, icon: Wallet },
          { key: 'commitments', label: `Commitments & Bills (${commitments.length})`, icon: CalendarDays },
          { key: 'debts', label: `Debt Payoff (${debts.length})`, icon: CreditCard },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as FinanceTab)}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all whitespace-nowrap ${
                isActive
                  ? 'bg-white/[0.08] border border-white/[0.15] text-white shadow-[0_0_15px_rgba(255,255,255,0.06)]'
                  : 'text-content-secondary hover:text-content-primary hover:bg-white/[0.03] border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-content-tertiary'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content Sections */}
      <div className="space-y-6">
        {(activeTab === 'all' || activeTab === 'incomes') && (
          <div className="finance-card-anim">
            <IncomeStreamsCard
              incomes={incomeItems}
              onAddIncome={async (data) => {
                await atomicAddIncomeItem(db, data);
              }}
              onDeleteIncome={async (id) => {
                await atomicDeleteIncomeItem(db, id);
              }}
            />
          </div>
        )}

        {(activeTab === 'all' || activeTab === 'commitments') && (
          <div className="finance-card-anim">
            <MonthlyCommitmentsCard
              commitments={commitments}
              monthlyRoadmaps={monthlyRoadmaps}
              onAddCommitment={async (data) => {
                await atomicAddCommitment(db, data);
              }}
              onUpdateCommitment={async (id, data) => {
                await atomicUpdateCommitment(db, id, data);
              }}
              onTogglePaid={async (id, isPaid, monthYear) => {
                await atomicToggleCommitmentPaid(db, id, isPaid, monthYear);
              }}
              onDeleteCommitment={async (id) => {
                await atomicDeleteCommitment(db, id);
              }}
            />
          </div>
        )}

        {(activeTab === 'all' || activeTab === 'debts') && (
          <div className="finance-card-anim">
            <DebtsManagerCard
              debts={debts}
              payments={debtPayments}
              onAddDebt={async (data) => {
                await atomicAddDebt(db, data);
              }}
              onUpdateDebt={async (id, data) => {
                await atomicUpdateDebt(db, id, data);
              }}
              onRecordPayment={async (data) => {
                await atomicRecordDebtPayment(db, data);
              }}
              onUpdatePayment={async (paymentId, data) => {
                await atomicUpdateDebtPayment(db, paymentId, data);
              }}
              onDeletePayment={async (paymentId) => {
                await atomicDeleteDebtPayment(db, paymentId);
              }}
              onDeleteDebt={async (id) => {
                await atomicDeleteDebt(db, id);
              }}
            />
          </div>
        )}
      </div>

      {/* Financial Profile Modal */}
      <FinancialProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        profile={profile}
        onSave={async (data) => {
          await atomicUpdateFinancialProfile(db, data);
        }}
      />
    </div>
  );
};
