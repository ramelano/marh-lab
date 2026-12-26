export type PreparedShareResult = "shared" | "cancelled" | "unsupported" | "failed";
type ShareTarget = { canShare?: (data: ShareData) => boolean; share?: (data: ShareData) => Promise<void> };
/** Called directly inside a tap handler, after the file has already been prepared. */
export async function sharePreparedFile(target: ShareTarget, file: File, title: string): Promise<PreparedShareResult> {
  const data = { files: [file] };
  try {
    if (!target.share || !target.canShare || !target.canShare(data)) return "unsupported";
    await target.share({ ...data, title });
    return "shared";
  } catch (error) {
    return (error as {name?: string})?.name === "AbortError" ? "cancelled" : "failed";
  }
}
