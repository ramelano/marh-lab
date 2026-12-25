// Names remain unique per firm because legacy cloud, ledger and glass modules key by name.
// Never silently merge two people merely because their names match.
import { normalizePhone, persistPhone } from "./phone";

type Contact = { id: string; name: string; phone?: string; addresses?: string[]; address?: string };
export const customerNameKey = (name: unknown) => String(name ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("tr");
export const cleanCustomerName = (name: unknown) => String(name ?? "").trim().replace(/\s+/g, " ");
const phoneKey = (phone: unknown) => {
  const normalized = normalizePhone(phone);
  return normalized.kind === "tr" || (normalized.kind === "international" && normalized.digits.length >= 8 && normalized.digits.length <= 15) ? normalized.digits : "";
};
export function customerNameCollision(customers: Contact[], name: string, exceptId?: string) {
  return customers.find(c => c.id !== exceptId && customerNameKey(c.name) === customerNameKey(name));
}
export function resolveQuoteCustomer(customers: Contact[], input: { name: string; phone: string; selectedId?: string; previousName?: string; previousPhone?: string }) {
  const name = cleanCustomerName(input.name);
  const phone = persistPhone(input.phone);
  if (!name) return { field: "customerName", error: "Müşteri adı gerekli. Geçici teklif için ayırt edilebilir bir müşteri adı girin." } as const;
  if (String(input.phone ?? "").trim() && !phoneKey(phone)) return { field: "customerPhone", error: "Geçerli bir müşteri telefonu girin veya alanı boş bırakın." } as const;
  const matches = customers.filter(c => customerNameKey(c.name) === customerNameKey(name));
  if (matches.length > 1) return { field: "customerName", error: "Arşivde aynı isimli birden fazla kayıt var. Önce müşteri kartlarını ayırt edici isimlerle düzenleyin." } as const;
  const match = matches[0];
  if (!match) return { name, phone, match: undefined };
  const storedPhone = phoneKey(match.phone), suppliedPhone = phoneKey(phone);
  const selected = input.selectedId === match.id;
  const prior = customerNameKey(input.previousName) === customerNameKey(name) &&
    phoneKey(input.previousPhone) === storedPhone;
  if (storedPhone && suppliedPhone && storedPhone !== suppliedPhone) {
    return { field: "customerName", error: "Bu isim arşivde farklı bir telefonla kayıtlı. Farklı müşteriyse adına firma/ilçe gibi ayırt edici bir bilgi ekleyin; numarası değiştiyse müşteri kartından güncelleyin." } as const;
  }
  if (!selected && !prior && !(storedPhone && suppliedPhone && storedPhone === suppliedPhone)) {
    return { field: "customerName", error: "Bu isim arşivde var. Aynı kişiyse arama listesinden kartını seçin; farklı kişiyse adına firma/ilçe gibi ayırt edici bilgi ekleyin." } as const;
  }
  return { name: match.name, phone: phone || match.phone || "", match };
}
export function mergeContactAddress<T extends Contact>(contact: T, phone: string, address: string): T {
  const addresses = [...new Set([...(contact.addresses || []), contact.address || "", address.trim()].filter(Boolean))];
  return { ...contact, phone: contact.phone || phone, addresses, address: contact.address || addresses[0] || "" };
}
