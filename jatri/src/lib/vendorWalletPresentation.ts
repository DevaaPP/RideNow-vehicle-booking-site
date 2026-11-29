type WalletRow = {
  transactionType?: string; category?: string; type?: string;
  amount?: number; balanceBefore?: number; balanceAfter?: number;
  metadata?: { walletEffect?: string; walletDebit?: number; duesAccrued?: number; platformDuesAccrued?: number };
};

export const isRideCommission = (row: WalletRow) =>
  row.transactionType === "COMMISSION" || row.category === "commission_deduct";
export const isRideRemittance = (row: WalletRow) => row.transactionType === "RIDE_REMITTANCE";
export const isCashReceived = (row: WalletRow) => row.transactionType === "CASH_COLLECTION";
export const isWalletEarning = (row: WalletRow) =>
  row.transactionType === "EARNING" || row.category === "partner_earning" || row.type === "earning";
export const isWalletWithdrawal = (row: WalletRow) =>
  row.transactionType === "WITHDRAWAL" || row.category === "withdrawal" || row.type === "withdrawal";

export function isInfoOnlyWalletRow(row: WalletRow) {
  return isCashReceived(row) || (isRideCommission(row) &&
    (row.metadata?.walletEffect === "informational" ||
      (row.balanceBefore != null && row.balanceBefore === row.balanceAfter &&
        !row.metadata?.duesAccrued && !row.metadata?.platformDuesAccrued)));
}

export function walletRowAmount(row: WalletRow) {
  const format = (amount: number) => "₹" + amount.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  if (isRideRemittance(row)) {
    return format(row.amount ?? 0);
  }
  if (isInfoOnlyWalletRow(row)) return format(row.amount ?? 0);
  return (isWalletEarning(row) || row.type === "credit" ? "+" : "−") + format(row.amount ?? 0);
}

export function walletRowHint(row: WalletRow) {
  if (isRideRemittance(row)) {
    const { walletDebit = 0, duesAccrued = 0 } = row.metadata || {};
    return `₹${walletDebit.toLocaleString("en-IN")} debited · ₹${duesAccrued.toLocaleString("en-IN")} added to dues`;
  }
  if (isInfoOnlyWalletRow(row)) return "No wallet balance change";
  return "";
}
