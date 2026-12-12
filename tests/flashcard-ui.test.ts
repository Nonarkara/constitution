import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import { JSDOM } from "jsdom";
import * as i18n from "../lib/i18n.ts";

test("flashcards render no answer or rating until reveal, and clear both on advance", async () => {
  const require = createRequire(import.meta.url);
  const dom = new JSDOM('<div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  })) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const React = require("react");
  const { createRoot } = require("react-dom/client");
  const words = (value: string) => ({ th: value, en: value, zh: value });
  const section = { number: 1, chapter: 1, th: "Fixture legal text" };
  const questions = ["First", "Second"].map((name) => ({
    id: name,
    chapter: 1,
    sections: [1],
    prompt: words(name + " recall question"),
    explanation: words(name + " answer explanation"),
  }));
  const registry: Record<string, unknown> = {
    "next/link": { __esModule: true, default: ({ children, ...props }: Record<string, unknown>) => React.createElement("a", props, children) },
    "next/navigation": { useSearchParams: () => new URLSearchParams() },
    "./Provider": { useStudy: () => ({ lang: "en", progress: { questions: {} }, annotations: {} }) },
    "./StudyArt": { StudyArt: () => null },
    "@/data/questions.json": questions,
    "@/lib/corpus": { sections: [section], chapters: [{ number: 1, title: words("General provisions") }], readingText: () => section.th },
    "@/lib/i18n": i18n,
    "@/lib/adaptive": { analyzeUserLearning: () => ({ recommendation: words("Try another deck"), weakestChapters: [], annotatedSectionsCount: 0 }) },
  };
  const source = readFileSync(new URL("../components/Flashcards.tsx", import.meta.url), "utf8");
  const output = ts.transpileModule(source, { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  } }).outputText;
  const module = { exports: {} as Record<string, unknown> };
  new Function("require", "module", "exports", output)(
    (id: string) => id in registry ? registry[id] : require(id), module, module.exports,
  );
  const doc = window.document;
  const root = createRoot(doc.getElementById("root"));
  const answer = () => doc.querySelector<HTMLDivElement>("#flashcard-answer")!;
  const hidden = () => {
    assert.equal(answer().hidden, true);
    assert.equal(answer().childElementCount, 0);
    assert.equal(doc.querySelector(".flashcard-rating-actions"), null);
  };
  try {
    await React.act(async () => root.render(React.createElement(module.exports.Flashcards)));
    hidden();
    assert.match(doc.querySelector(".flashcard-question h2")?.textContent ?? "", /First recall/);
    await React.act(async () => doc.querySelector<HTMLButtonElement>('button[aria-controls="flashcard-answer"]')!.click());
    assert.equal(answer().hidden, false);
    assert.match(answer().textContent ?? "", /First answer explanation/);
    assert.equal(answer().querySelector(".flashcard-citations a")?.getAttribute("href"), "/section/?n=1");
    await React.act(async () => answer().querySelectorAll("button")[1].click());
    hidden();
    assert.match(doc.querySelector(".flashcard-question h2")?.textContent ?? "", /Second recall/);
    assert.match(doc.querySelector(".flashcard-meta-bar")?.textContent ?? "", /1 Recalled this round/);
  } finally {
    await React.act(async () => root.unmount());
    window.close();
  }
});
