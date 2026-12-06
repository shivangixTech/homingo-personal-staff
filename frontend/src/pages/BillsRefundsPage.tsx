import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Receipt,
  CreditCard,
  RefreshCw,
  Copy,
  ShieldCheck,
  Send,
} from 'lucide-react';
import { apiService } from '../services/api';
import type { BillItem, RefundItem } from '../types';
import { Card, MetricCard } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { formatCurrency, formatDate } from '../utils/formatters';
import { useToast } from '../context/ToastContext';

export const BillsRefundsPage: React.FC = () => {
  const { toast } = useToast();
  const [bills, setBills] = useState<BillItem[]>([]);
  const [refunds, setRefunds] = useState<RefundItem[]>([]);
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyBillId, setBusyBillId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ merchant: string; text: string } | null>(null);

  const loadFinancials = useCallback(async () => {
    try {
      const [billsData, refundsData] = await Promise.all([
        apiService.getBills(),
        apiService.getRefunds(),
      ]);
      setBills(billsData);
      setRefunds(refundsData);
      setLoadError(null);
    } catch (err) {
      console.error('Failed to load financials', err);
      setLoadError(err instanceof Error ? err.message : 'Could not load bills.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load after the effect returns (async), so no setState runs during the effect itself.
    void Promise.resolve().then(loadFinancials);
  }, [loadFinancials]);

  const unpaidBills = bills.filter((b) => b.status !== 'paid');
  const totalUpcomingBills = unpaidBills.reduce((sum, b) => sum + b.amount, 0);
  const nextBill = [...unpaidBills].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const openRefunds = refunds.filter((r) => r.status !== 'refunded');
  const totalRefundsTracked = openRefunds.reduce((sum, r) => sum + r.claimAmount, 0);

  // Paying never happens here: it only creates a pending approval.
  const handleRequestPayment = async (bill: BillItem) => {
    setBusyBillId(bill.id);
    try {
      const approval = await apiService.requestBillPayment(bill.id);
      toast({
        title: `Payment prepared — ${approval.id}`,
        description: `${bill.merchant} ${formatCurrency(bill.amount, bill.currency)} is waiting for your approval. Nothing is paid yet.`,
        type: 'info',
      });
      navigate('/approvals');
    } catch (err) {
      toast({
        title: 'Could not prepare payment',
        description: err instanceof Error ? err.message : undefined,
        type: 'critical',
      });
      loadFinancials();
    } finally {
      setBusyBillId(null);
    }
  };

  const handleDraftFollowUp = async (refund: RefundItem) => {
    try {
      const text = await apiService.draftRefundFollowUp(refund.id);
      setDraft({ merchant: refund.merchant, text });
    } catch (err) {
      toast({
        title: 'Could not draft follow-up',
        description: err instanceof Error ? err.message : undefined,
        type: 'critical',
      });
    }
  };

  const copyDraft = async () => {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft.text);
      toast({ title: 'Draft copied', description: 'Paste it into your message to the seller.', type: 'success' });
    } catch {
      toast({ title: 'Copy failed', description: 'Select the text and copy it manually.', type: 'warning' });
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-xs text-slate-400">Loading bills and refunds…</div>;
  }

  return (
    <div className="space-y-6">
      {loadError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300">
          {loadError} <button className="underline" onClick={loadFinancials}>Retry</button>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Bills & Refunds
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Homingo tracks due dates and pending refunds. It prepares payments, but never pays without your approval.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="indigo" size="md" dot>
            Approval required for every payment
          </Badge>
        </div>
      </div>

      {/* Top Financial Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Bills due"
          value={formatCurrency(totalUpcomingBills)}
          subValue={`${unpaidBills.length} unpaid bill${unpaidBills.length === 1 ? '' : 's'}`}
          trend={{
            direction: 'neutral',
            text: nextBill ? `Next: ${nextBill.merchant}, ${formatDate(nextBill.dueDate)}` : 'Nothing due',
          }}
          icon={<CreditCard className="w-4 h-4 text-indigo-500" />}
        />
        <MetricCard
          label="Refunds pending"
          value={formatCurrency(totalRefundsTracked)}
          subValue={`${openRefunds.length} open refund${openRefunds.length === 1 ? '' : 's'}`}
          trend={{ direction: 'neutral', text: 'Follow-up drafts are never sent automatically' }}
          icon={<RefreshCw className="w-4 h-4 text-emerald-500" />}
        />
        <MetricCard
          label="Payment safety"
          value="Approval first"
          subValue="Every payment needs your OK"
          badge={<Badge variant="success" size="sm">On</Badge>}
          icon={<ShieldCheck className="w-4 h-4 text-emerald-500" />}
        />
      </div>

      {/* Two Columns: Upcoming Bills & Tracked Refunds */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upcoming Bills (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-indigo-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                Bills
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {bills.length} bills
            </span>
          </div>

          <div className="space-y-3">
            {bills.map((bill) => (
              <Card
                key={bill.id}
                className="p-4 transition-all"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {bill.merchant}
                      </span>
                      <Badge
                        variant={
                          bill.status === 'paid'
                            ? 'success'
                            : 'neutral'
                        }
                        size="sm"
                      >
                        {bill.status === 'scheduled' ? 'due' : bill.status}
                      </Badge>
                      {bill.autoPayEnabled ? (
                        <span className="text-[10px] text-slate-400 font-mono">
                          AutoPay ON
                        </span>
                      ) : (
                        <Badge variant="warning" size="sm">
                          Needs approval
                        </Badge>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {bill.serviceCategory} • Due {formatDate(bill.dueDate)}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <span className="text-base font-bold text-slate-900 dark:text-white font-mono">
                      {formatCurrency(bill.amount, bill.currency)}
                    </span>
                    {!bill.autoPayEnabled && bill.status === 'scheduled' ? (
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={busyBillId === bill.id}
                        disabled={busyBillId !== null}
                        onClick={() => handleRequestPayment(bill)}
                        aria-label={`Prepare payment of ${bill.merchant} for approval`}
                      >
                        Prepare payment
                      </Button>
                    ) : (
                      <span className="text-[11px] text-slate-400 font-mono">
                        {bill.status === 'paid' ? 'Paid (simulated)' : 'Auto-debit'}
                      </span>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>

        {/* Autonomous Refund Disputes (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-emerald-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                Refunds
              </h3>
            </div>
            <Badge variant="indigo" size="sm">
              Tracked
            </Badge>
          </div>

          <div className="space-y-3">
            {refunds.map((refund) => {
              const isStalled = refund.status === 'under_review';
              return (
                <Card
                  key={refund.id}
                  className={`p-4 space-y-3 ${
                    isStalled ? 'border-amber-200 dark:border-amber-500/30' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {refund.merchant}
                      </h4>
                      <span className="text-[10px] text-slate-400 font-mono">
                        Tracking: {refund.trackingId}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                        +{formatCurrency(refund.claimAmount, refund.currency)}
                      </span>
                      <div className="mt-0.5">
                        <Badge
                          variant={
                            refund.status === 'refunded'
                              ? 'success'
                              : refund.status === 'merchant_approved'
                              ? 'indigo'
                              : 'warning'
                          }
                          size="sm"
                        >
                          {refund.status.replace('_', ' ')}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl border text-[11px] leading-relaxed bg-slate-50 border-slate-200 text-slate-700 dark:bg-slate-950/80 dark:border-slate-800 dark:text-slate-300">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Status:
                    </span>{' '}
                    {refund.negotiationStep}
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                    <span>Filed {formatDate(refund.dateInitiated)}</span>
                    {isStalled && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleDraftFollowUp(refund)}
                        leftIcon={<Send className="w-3 h-3 text-indigo-500" />}
                      >
                        Draft follow-up
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
      {draft && (
        <Modal
          isOpen
          onClose={() => setDraft(null)}
          title={`Follow-up draft for ${draft.merchant}`}
          description="This draft is not sent. Copy it and send it yourself."
          footer={
            <Button variant="primary" size="sm" onClick={copyDraft} leftIcon={<Copy className="w-3.5 h-3.5" />}>
              Copy draft
            </Button>
          }
        >
          <p className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
            {draft.text}
          </p>
        </Modal>
      )}
    </div>
  );
};