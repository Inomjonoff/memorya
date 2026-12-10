import { describe, expect, it } from "vitest";
import { evaluateRecallGuess } from "@/lib/study/recall-check";

describe("evaluateRecallGuess", () => {
  it("returns empty when input is blank", () => {
    const res = evaluateRecallGuess("   ", {
      uzbek: "o‘qimoq",
      russian: "читать",
    });
    expect(res.status).toBe("empty");
    expect(res.scorePct).toBe(0);
  });

  it("matches Uzbek apostrophe variants accurately as exact", () => {
    const res = evaluateRecallGuess("o'qimoq", {
      uzbek: "o‘qimoq",
      russian: "читать",
    });
    expect(res.status).toBe("exact");
    expect(res.scorePct).toBe(100);
    expect(res.matchedLang).toBe("uz");
  });

  it("matches comma-separated synonym meanings accurately", () => {
    const res = evaluateRecallGuess("nasihat", {
      uzbek: "maslahat, nasihat",
      russian: "совет",
    });
    expect(res.status).toBe("exact");
    expect(res.scorePct).toBe(100);
    expect(res.matchedTarget).toBe("nasihat");
  });

  it("matches Russian translation when user answers in Russian", () => {
    const res = evaluateRecallGuess("совет", {
      uzbek: "maslahat",
      russian: "совет, рекомендация",
    });
    expect(res.status).toBe("exact");
    expect(res.matchedLang).toBe("ru");
  });

  it("grades minor spelling typos as close", () => {
    const res = evaluateRecallGuess("maslahatt", {
      uzbek: "maslahat",
      russian: "совет",
    });
    expect(res.status).toBe("close");
    expect(res.scorePct).toBeGreaterThanOrEqual(60);
    expect(res.scorePct).toBeLessThan(92);
  });

  it("grades unrelated guesses as miss", () => {
    const res = evaluateRecallGuess("kompyuter", {
      uzbek: "maslahat",
      russian: "совет",
    });
    expect(res.status).toBe("miss");
    expect(res.scorePct).toBeLessThan(60);
  });
});
