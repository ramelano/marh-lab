import { describe, expect, it } from "vitest";
import {
  billPayments, categoryMatrix, chequeSummary, countFromBreakdown, docLabel, dueItems, importEntriesFromCsv, isLocked, nextDocumentNo, parseCsv, parseTrDate, parseTrNumber,
  partyBalances, partyStatement, type FinanceBill, type FinanceCheque, type FinanceEntry, type FinanceParty,
} from "../model";
import { amountInWords } from "../exports";
import { billFromRow, billToRow, cashCountFromRow, cashCountToRow, chequeFromRow, chequeToRow, entryFromRow, entryToRow, partyFromRow, partyToRow } from "../cloud";
import { fullExportSheets, trDate } from "../fullExport";
import { computeReceivables, EMPTY_EXTRAS } from "../model";

const T = "11111111-1111-4111-8111-111111111111";
const P1 = "00000000-0000-4000-8000-000000000801";
const P2 = "00000000-0000-4000-8000-000000000802";
const party = (id: string, name: string, opening = 0): FinanceParty => ({ id, name, kind: "supplier", openingBalance: opening });
const bill = (id: string, partyId: string, date: string, amount: number, extra: Partial<FinanceBill> = {}): FinanceBill => ({ id, partyId, date, amount, ...extra });
const pay = (id: string, partyId: string, date: string, amount: number, extra: Partial<FinanceEntry> = {}): FinanceEntry => ({ id, kind: "expense", amount, date, partyId, ...extra });

describe("belge numarası ve dönem kilidi", () => {
  it("aynı yıl/önekteki en büyük numaranın bir fazlasını verir", () => {
    expect(nextDocumentNo([], "MKB", 2026)).toBe("MKB-2026-0001");
    expect(nextDocumentNo(["MKB-2026-0007", "MKB-2026-0003", "MKB-2025-0099", "X-2026-0050", undefined], "MKB", 2026)).toBe("MKB-2026-0008");
    expect(nextDocumentNo(["KD-2026-0001"], "kd ", 2026)).toBe("KD-2026-0002");
  });
  it("belge etiketi tür + numara", () => {
    expect(docLabel("fatura", "A-1")).toBe("Fatura A-1");
    expect(docLabel("", "")).toBe("");
  });
  it("kilit tarihi dahil öncesini kilitler", () => {
    expect(isLocked("2026-11-30", "2026-11-30")).toBe(true);
    expect(isLocked("2026-12-01", "2026-11-30")).toBe(false);
    expect(isLocked("2026-01-01", "")).toBe(false);
    expect(isLocked(undefined, "2026-11-30")).toBe(false);
  });
});

describe("cariler (tedarikçi/usta)", () => {
  const parties = [party(P1, "Demo Alüminyum", 15000), party(P2, "Örnek Cam")];
  const bills = [bill("b1", P1, "2026-12-03", 48500), bill("b2", P1, "2026-12-10", 10000), bill("b3", P2, "2026-12-06", 36200), bill("bx", P2, "2026-12-07", 999, { isDeleted: true })];
  const entries = [pay("e1", P1, "2026-12-10", 20000), pay("e2", P1, "2026-12-12", 50000), pay("e3", P2, "2026-12-15", 5000), { id: "e4", kind: "income", amount: 1000, date: "2026-12-16", partyId: P2 } as FinanceEntry, pay("x", "", "2026-12-01", 777)];
  it("ödemeler önce açılış borcunu sonra en eski alışı kapatır (FIFO)", () => {
    const paid = billPayments(bills, entries, parties);
    // P1: 70.000 ödeme − 15.000 açılış = 55.000 → b1 48.500 tam, b2 6.500 kısmi
    expect(paid.get("b1")).toBe(48500);
    expect(paid.get("b2")).toBe(6500);
    // P2: 5.000 − 1.000 iade = 4.000
    expect(paid.get("b3")).toBe(4000);
    expect(paid.has("bx")).toBe(false);
  });
  it("bakiye = açılış + alış − ödeme, açık alış sayısı", () => {
    const list = partyBalances(parties, bills, entries);
    const p1 = list.find((b) => b.party.id === P1)!;
    expect(p1.billed).toBe(58500); expect(p1.paid).toBe(70000); expect(p1.balance).toBe(3500); expect(p1.openBills).toBe(1);
    const p2 = list.find((b) => b.party.id === P2)!;
    expect(p2.balance).toBe(32200); expect(p2.openBills).toBe(1);
    expect(list[0].party.id).toBe(P2); // en yüksek borç önce
  });
  it("ekstre: açılış, tarih aralığı ve yürüyen bakiye", () => {
    const st = partyStatement(parties[0], bills, entries, "2026-12-05");
    expect(st.opening).toBe(63500); // 15.000 + 48.500 (5 Aralık öncesi)
    expect(st.rows.map((r) => r.balance)).toEqual([73500, 53500, 3500]);
    expect(st.closing).toBe(3500);
    expect(st.credit).toBe(10000); expect(st.debit).toBe(70000);
  });
});

describe("çek / senet", () => {
  const cq = (id: string, o: Partial<FinanceCheque>): FinanceCheque => ({ id, kind: "cek", direction: "in", amount: 1000, dueDate: "2027-01-15", status: "portfolio", ...o });
  const cheques = [cq("c1", { amount: 30000, dueDate: "2027-01-15" }), cq("c2", { amount: 18500, dueDate: "2026-12-14" }), cq("c3", { direction: "out", amount: 25000, dueDate: "2026-12-20" }), cq("c4", { status: "collected", amount: 12000 }), cq("c5", { status: "bounced", amount: 4000 }), cq("c6", { isDeleted: true, amount: 99999 })];
  it("portföy, verilen, bu hafta, gecikmiş, karşılıksız", () => {
    const s = chequeSummary(cheques, "2026-12-17");
    expect(s.inPortfolio).toBe(48500); expect(s.inCount).toBe(2);
    expect(s.outOpen).toBe(25000); expect(s.outCount).toBe(1);
    expect(s.dueThisWeek).toBe(25000);
    expect(s.overdue).toBe(18500);
    expect(s.bounced).toBe(4000);
  });
  it("vadeler listesine portföydeki çekler ve vadeli alışlar girer", () => {
    const items = dueItems([], [], "2026-12-17", [], { cheques, bills: [bill("b1", P1, "2026-12-03", 48500, { dueDate: "2027-01-03" })], parties: [party(P1, "Demo Alüminyum")] });
    const sources = items.map((i) => i.source);
    expect(sources).toContain("cheque");
    expect(items.some((i) => i.source === "cheque" && i.overdue && i.amount === 18500)).toBe(true);
    expect(items.some((i) => i.id.includes("c4") || i.id.includes("c6"))).toBe(false);
  });
});

describe("gün sonu ve raporlar", () => {
  it("banknot sayımından toplam (negatif/ondalık adet yok sayılır)", () => {
    expect(countFromBreakdown({ "200": 150, "100": 100, "50": 24, "0.5": 3, "10": -2, "5": 1.7 })).toBe(41206.5);
  });
  it("gider kategorisi × ay matrisi, toplamı büyükten küçüğe", () => {
    const entries: FinanceEntry[] = [
      { id: "1", kind: "expense", amount: 1000, date: "2026-11-02", category: "Malzeme" },
      { id: "2", kind: "expense", amount: 500, date: "2026-12-02", category: "Malzeme" },
      { id: "3", kind: "expense", amount: 2000, date: "2026-12-05", category: "Kira" },
      { id: "4", kind: "income", amount: 9999, date: "2026-12-05", category: "Kira" },
      { id: "5", kind: "expense", amount: 300, date: "2026-12-06" },
    ];
    const m = categoryMatrix(entries, ["2026-11", "2026-12"]);
    expect(m.map((r) => r.category)).toEqual(["Kira", "Malzeme", "Kategorisiz"]);
    expect(m[1].values).toEqual([1000, 500]);
    expect(m[0].total).toBe(2000);
  });
  it("tutar yazıyla (makbuz)", () => {
    expect(amountInWords(30000)).toBe("Yalnız Otuzbin TL");
    expect(amountInWords(1250.5)).toBe("Yalnız Binikiyüzelli TL elli Kr");
    expect(amountInWords(0)).toBe("Yalnız Sıfır TL");
    expect(amountInWords(2_100_000)).toBe("Yalnız İkimilyonyüzbin TL");
  });
});

describe("toplu içe aktarma (CSV)", () => {
  it("Türkçe sayı ve tarih biçimlerini okur", () => {
    expect(parseTrNumber("1.250,50")).toBe(1250.5);
    expect(parseTrNumber("₺1.250")).toBe(1250);
    expect(parseTrNumber("1250.5")).toBe(1250.5);
    expect(parseTrNumber("2.500 TL")).toBe(2500);
    expect(Number.isNaN(parseTrNumber(""))).toBe(true);
    expect(parseTrDate("31.12.2026")).toBe("2026-12-31");
    expect(parseTrDate("1/2/2026")).toBe("2026-02-01");
    expect(parseTrDate("2026-12-31T10:00")).toBe("2026-12-31");
    expect(parseTrDate("dün")).toBe("");
  });
  it("noktalı virgül, tırnak ve BOM destekli CSV", () => {
    expect(parseCsv('\ufeffa;b\r\n"x;y";"say ""merhaba"""\n\n')).toEqual([["a", "b"], ["x;y", 'say "merhaba"']]);
    expect(parseCsv("a,b\n1,2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("satırları harekete çevirir, hatalı satırları raporlar", () => {
    const csv = ["Tarih;Tür (Gelir/Gider);Tutar;Kişi / Firma;Açıklama;Kategori;Ödeme şekli;Belge no", "05.12.2026;Gelir;1.500,00;Ahmet Demir;Kapora;Kapora;Nakit;MKB-1", "06.12.2026;Gider;-250;Market;Çay;Mutfak;Nakit;", "hatalı;Gelir;10;;;;;", "07.12.2026;Gelir;abc;;;;;"].join("\n");
    const res = importEntriesFromCsv(csv, (line) => "imp-" + line);
    expect(res.entries).toHaveLength(2);
    expect(res.entries[0]).toMatchObject({ id: "imp-2", kind: "income", amount: 1500, date: "2026-12-05" });
    expect(res.entries[1]).toMatchObject({ kind: "expense", amount: 250, date: "2026-12-06" });
    expect(res.errors.map((e) => e.line)).toEqual([4, 5]);
    expect(importEntriesFromCsv("Ad;Soyad\nx;y", () => "x").errors[0].line).toBe(1);
  });
});

describe("bulut eşlemeleri (tur 2 tabloları)", () => {
  it("cari, alış, çek ve kasa sayımı satırları gidiş-dönüş korunur", () => {
    const p: FinanceParty = { id: P1, name: "Demo Alüminyum", kind: "subcontractor", phone: "0332", email: "", taxOffice: "Selçuk", taxNo: "123", iban: "TR00", address: "", note: "", openingBalance: 1500.5, isArchived: false, isDeleted: false };
    expect(partyFromRow(partyToRow(T, p))).toMatchObject({ id: P1, name: "Demo Alüminyum", kind: "subcontractor", taxOffice: "Selçuk", openingBalance: 1500.5 });
    const b: FinanceBill = { id: "00000000-0000-4000-8000-000000000851", partyId: P1, date: "2026-12-03", dueDate: "2027-01-03", amount: 48500, documentType: "fatura", documentNo: "A-1", category: "Malzeme", description: "Profil" };
    expect(billFromRow(billToRow(T, b, { quoteId: null }))).toMatchObject({ partyId: P1, date: "2026-12-03", dueDate: "2027-01-03", amount: 48500, documentNo: "A-1" });
    const c: FinanceCheque = { id: "00000000-0000-4000-8000-000000000901", kind: "senet", direction: "out", serialNo: "S-1", amount: 25000, dueDate: "2027-02-01", status: "endorsed", partyId: P1 };
    expect(chequeFromRow(chequeToRow(T, c, { customerId: null, quoteId: null }))).toMatchObject({ kind: "senet", direction: "out", status: "endorsed", amount: 25000, dueDate: "2027-02-01" });
    const k = { id: "00000000-0000-4000-8000-000000000951", date: "2026-12-16", accountId: P2, expected: 100, counted: 90, difference: -10, breakdown: { "50": 1, "20": 2 } };
    expect(cashCountFromRow(cashCountToRow(T, k))).toMatchObject({ date: "2026-12-16", expected: 100, counted: 90, difference: -10, breakdown: { "50": 1, "20": 2 } });
  });
  it("harekette cari, belge ve çek bağlantıları taşınır", () => {
    const e: FinanceEntry = { id: "00000000-0000-4000-8000-000000000461", kind: "income", amount: 30000, date: "2026-12-15", partyId: P1, documentType: "makbuz", documentNo: "MKB-2026-0007", chequeId: "00000000-0000-4000-8000-000000000901" };
    expect(entryFromRow(entryToRow(T, e, { customerId: null, quoteId: null }))).toMatchObject({ partyId: P1, documentType: "makbuz", documentNo: "MKB-2026-0007", chequeId: e.chequeId });
  });
});

describe("Tüm verilerimi indir", () => {
  it("çalışma kitabı tüm sayfaları Türkçe tarih ve ₺ sütunlarıyla üretir", () => {
    const entries: FinanceEntry[] = [{ id: "e1", kind: "income", amount: 1000, date: "2026-12-05", customerName: "Ahmet", documentType: "makbuz", documentNo: "MKB-2026-0001" }];
    const sheets = fullExportSheets({
      username: "ornek", companyName: "Örnek", customers: [{ name: "Ahmet", phone: "0555", addresses: ["Meram"] }], quotes: [{ orderCode: "TKL-1", date: "2026-12-01", customerName: "Ahmet", status: "approved", items: [{}] }],
      quoteTotal: () => 5000, entries, extras: { ...EMPTY_EXTRAS, parties: [party(P1, "Demo", 100)] }, receivables: computeReceivables([], entries, []), customersList: [], defaultAccountId: "cash", today: "2026-12-17",
    });
    expect(sheets.map((s) => s.name)).toEqual(["Müşteriler", "Teklifler", "Hareketler", "Alacaklar", "Müşteri bakiyeleri", "Vadeler", "Hesaplar", "Virmanlar", "Cariler", "Alışlar", "Çek-Senet", "Kasa sayımları"]);
    expect(sheets.every((s) => s.name.length <= 31)).toBe(true);
    const hareket = sheets.find((s) => s.name === "Hareketler")!;
    expect(hareket.rows[1][0]).toBe("05.12.2026");
    expect(hareket.rows[1][9]).toBe("Tahsilat makbuzu MKB-2026-0001");
    expect(hareket.moneyCols).toEqual([3]);
    expect(sheets[1].rows[1]).toEqual(["TKL-1", "01.12.2026", "Ahmet", "", "", "Onaylandı", 5000, "", 1]);
    expect(sheets.find((s) => s.name === "Cariler")!.rows[1][6]).toBe(100);
  });
  it("muhasebe kapalıyken yalnız müşteri ve teklifler", () => {
    const sheets = fullExportSheets({ username: "x", companyName: "x", customers: [], quotes: [], quoteTotal: () => 0, entries: [], extras: EMPTY_EXTRAS, receivables: computeReceivables([], [], []), customersList: [], defaultAccountId: "c", today: "2026-12-17", includeFinance: false });
    expect(sheets.map((s) => s.name)).toEqual(["Müşteriler", "Teklifler"]);
    expect(trDate("2026-01-09T10:00:00Z")).toBe("09.01.2026");
    expect(trDate("23 Kas 2026")).toBe("23 Kas 2026");
  });
});
