// Fiş / fatura fotoğrafları: ÖZEL "finance-receipts" bucket'ı, firma klasörü (RLS ile korunur).
import { supabase } from "../lib/supabase";

export const RECEIPT_MAX_BYTES = 2 * 1024 * 1024;
export type ReceiptApi = { upload: (entryId: string, file: File) => Promise<string>; url: (path: string) => Promise<string>; remove: (path: string) => Promise<void> };

/** Fotoğrafı en fazla 1600 px ve JPEG %70 olacak şekilde küçültür; PDF olduğu gibi kalır. */
export async function compressImage(file: File, maxSide = 1600, quality = 0.7): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("Fotoğraf okunamadı.")); i.src = url; });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    return blob && blob.size < file.size ? blob : file.size <= RECEIPT_MAX_BYTES ? file : (blob || file);
  } finally { URL.revokeObjectURL(url); }
}

export function createReceiptApi(tenantId: string): ReceiptApi | null {
  if (!supabase || !tenantId) return null;
  const client = supabase;
  return {
    async upload(entryId, file) {
      const blob = await compressImage(file);
      if (blob.size > RECEIPT_MAX_BYTES) throw new Error("Dosya 2 MB'tan büyük; daha küçük bir fotoğraf seçin.");
      const ext = blob.type === "application/pdf" ? "pdf" : blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
      const path = tenantId + "/" + entryId + "-" + Date.now() + "." + ext;
      const { error } = await client.storage.from("finance-receipts").upload(path, blob, { upsert: false, contentType: blob.type || "image/jpeg" });
      if (error) throw error;
      return path;
    },
    async url(path) {
      const { data, error } = await client.storage.from("finance-receipts").createSignedUrl(path, 600);
      if (error || !data?.signedUrl) throw error || new Error("Belge açılamadı.");
      return data.signedUrl;
    },
    async remove(path) { await client.storage.from("finance-receipts").remove([path]); },
  };
}
