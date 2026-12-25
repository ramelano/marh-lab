import type { QuoteItem } from "./quote-workflow";

export type QuoteItemField = "widthCm" | "heightCm" | "panels" | "quantity" | "unitPrice";
export type FieldError = { field: QuoteItemField; message: string };
const presentNumber = (value: unknown) => value != null && String(value).trim() !== "" && Number.isFinite(Number(value));

/** Keep the same offer requirements, with field-specific feedback instead of one generic toast. */
export function quoteItemFieldErrors(item: QuoteItem): FieldError[] {
  const errors: FieldError[] = [];
  const positive = (field: QuoteItemField, label: string, integer = false) => {
    const value = item?.[field];
    if (!presentNumber(value) || Number(value) <= 0 || (integer && !Number.isSafeInteger(Number(value)))) {
      errors.push({ field, message: integer ? `${label} 1 veya daha büyük bir tam sayı olmalıdır.` : `${label} girin (0'dan büyük, mm).` });
    }
  };
  positive("widthCm", "Genişlik");
  positive("heightCm", "Yükseklik");
  positive("panels", "Kanat / cam sayısı", true);
  positive("quantity", "Cephe adedi", true);
  if (!presentNumber(item?.unitPrice) || Number(item.unitPrice) < 0) errors.push({ field: "unitPrice", message: "Birim fiyat girin (0 veya daha büyük)." });
  return errors;
}

export function glassLineFieldErrors(line: {widthMm: number; heightMm: number; quantity: number}) {
  return {
    widthMm: Number.isFinite(line.widthMm) && line.widthMm > 0 ? "" : "En girin (0'dan büyük mm).",
    heightMm: Number.isFinite(line.heightMm) && line.heightMm > 0 ? "" : "Boy girin (0'dan büyük mm).",
    quantity: Number.isSafeInteger(line.quantity) && line.quantity > 0 ? "" : "Adet pozitif tam sayı olmalı.",
  };
}
