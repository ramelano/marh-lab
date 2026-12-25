import {describe,it,expect} from "vitest";
import {parseMoneyEntry,formatMoneyEntry,normalizeMoneyEntry} from "../ui";
describe("strict Turkish money entry",()=>{
  it("preserves amounts through formatting and editing",()=>{
    for(const [input,amount] of [["13300",13300],["13.300,50",13300.5],["₺ 13 300,50",13300.5],["13300.5",13300.5],["1.000.000,01",1000000.01],["0,01",0.01],["10,",10],["13.300",13300]] as const){
      expect(parseMoneyEntry(input)).toBe(amount);
      expect(parseMoneyEntry(normalizeMoneyEntry(input))).toBe(amount);
    }
    expect(formatMoneyEntry(13300)).toBe("13.300,00");
  });
  it("does not silently coerce invalid or ambiguous amounts",()=>{
    for(const input of ["", "1.2.3","1,234","13.30,50","1e5","1,2,3","-100","9007199254740992","13 30"]){
      expect(parseMoneyEntry(input)).toBeNaN();
      expect(normalizeMoneyEntry(input)).toBe(input);
    }
  });
});
