// Üye çalışma alanı teması. Kayıtlı seçim yoksa açık tema kullanılır; kullanıcı Ayarlar’dan koyuya geçebilir.

export type MemberTheme = "light" | "dark";

export const DEFAULT_MEMBER_THEME: MemberTheme = "light";

/** Yalnızca açık "dark" koyu temadır. Eksik veya geçersiz değer açık temaya düşer. */
export function normalizeMemberTheme(value: unknown): MemberTheme {
  return value === "dark" ? "dark" : DEFAULT_MEMBER_THEME;
}
