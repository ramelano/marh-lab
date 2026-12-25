import React from "react";

export type QuoteStatusFilter = "all" | "pending" | "approved";

const SYSTEMS = ["Tümü", "Giyotin", "Katlanır", "Sürme", "Isıcamlı"];

export function QuoteFilters({ status, search, system, pendingCount, approvedCount, onStatus, onSearch, onSystem }: {
  status: QuoteStatusFilter;
  search: string;
  system: string;
  pendingCount: number;
  approvedCount: number;
  onStatus: (value: QuoteStatusFilter) => void;
  onSearch: (value: string) => void;
  onSystem: (value: string) => void;
}) {
  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-3">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Teklif durumu">
        {([
          ["pending", `Bekleyenler (${pendingCount})`],
          ["approved", `Onaylananlar (${approvedCount})`],
          ["all", `Tümü (${pendingCount + approvedCount})`],
        ] as Array<[QuoteStatusFilter, string]>).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={status === id} onClick={() => onStatus(id)} className={`rounded-xl px-3 py-2 text-xs font-bold ${status === id ? "bg-amber-500 text-slate-950" : "bg-slate-800 text-slate-200"}`}>{label}</button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Müşteri, proje kodu veya sistem ara" className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
        <select value={system} onChange={(e) => onSystem(e.target.value)} className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" aria-label="Sistem tipi">
          {SYSTEMS.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>
    </div>
  );
}

export function QuoteMoney({ total, net, marginPct }: { total: number; net: number; marginPct: number }) {
  return (
    <div className="quote-profit-row text-right min-w-0 w-full sm:w-auto">
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wide text-slate-500">Tutar</div>
        <b className="block text-base font-black text-white">₺{Number(total || 0).toLocaleString("tr-TR")}</b>
      </div>
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wide text-slate-500">Tahmini net kazanç</div>
        <span className={`block text-sm font-extrabold leading-tight ${net >= 0 ? "text-emerald-300" : "text-rose-300"}`}>₺{Number(net || 0).toLocaleString("tr-TR")}</span>
        <span className={`block text-[11px] font-bold ${net >= 0 ? "text-emerald-300" : "text-rose-300"}`}>%{Number(marginPct || 0).toLocaleString("tr-TR")}</span>
      </div>
    </div>
  );
}
