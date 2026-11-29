import { vendorRupees, type VendorFareSplit } from "@/lib/vendorFareSettlement";

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});

export function formatVendorPaise(paise: number) {
  return inr.format(vendorRupees(paise));
}

export default function VendorFareBreakdown({ split }: { split: VendorFareSplit }) {
  const items: [string, number][] = [
    ["Customer total", split.grossPaise],
    ["Rider booking fee", split.riderBookingFeePaise],
    ["Rider tax", split.riderTaxPaise],
    ["Previous rider dues", split.riderDuesPaise],
    [`Vendor commission (${split.commissionBps / 100}% of transport fare)`, split.commissionPaise],
  ];
  return (
    <>
      <dl className="space-y-2">
        {items.map(([label, value], i) => (i < 2 || value > 0) && (
          <div key={label} className="flex justify-between gap-3">
            <dt>{label}</dt>
            <dd className="shrink-0 font-semibold tabular-nums">{formatVendorPaise(value)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-[var(--border-default)] pt-2">
          <dt>Total excluded from driver payout</dt>
          <dd className="shrink-0 font-semibold tabular-nums">{formatVendorPaise(split.grossPaise - split.netPaise)}</dd>
        </div>
        <div className="flex justify-between gap-3 font-bold text-[var(--text-primary)]">
          <dt>Net driver fare</dt>
          <dd className="shrink-0 tabular-nums">{formatVendorPaise(split.netPaise)}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs">Any older driver wallet dues repaid from this ride are shown separately in your wallet.</p>
    </>
  );
}
