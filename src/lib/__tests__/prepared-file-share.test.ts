import { describe, expect, it, vi } from "vitest";
import { sharePreparedFile } from "../prepared-file-share";
const file = new File(["PDF"], "cam.pdf", {type:"application/pdf"});
describe("prepared PDF native sharing", () => {
  it("calls native share synchronously in the tap, with file attachment", async () => {
    const share=vi.fn().mockResolvedValue(undefined);
    const pending=sharePreparedFile({canShare:()=>true,share},file,"Cam siparişi");
    expect(share).toHaveBeenCalledWith({files:[file],title:"Cam siparişi"});
    expect(await pending).toBe("shared");
  });
  it("offers a download fallback when file sharing is unavailable",async()=>{
    expect(await sharePreparedFile({},file,"Cam")).toBe("unsupported");
    const share=vi.fn(); expect(await sharePreparedFile({canShare:()=>false,share},file,"Cam")).toBe("unsupported");expect(share).not.toHaveBeenCalled();
  });
  it("separates cancellation from permission error",async()=>{
    expect(await sharePreparedFile({canShare:()=>true,share:()=>Promise.reject({name:"AbortError"})},file,"Cam")).toBe("cancelled");
    expect(await sharePreparedFile({canShare:()=>true,share:()=>Promise.reject({name:"NotAllowedError"})},file,"Cam")).toBe("failed");
  });
});
