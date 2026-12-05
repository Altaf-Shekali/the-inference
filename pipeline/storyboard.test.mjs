import assert from "node:assert/strict";
import test from "node:test";

process.env.GEMINI_API_KEY = "storyboard-test-key";
const { geminiNarrative, geminiRepairStoryScenes } = await import("./gemini.mjs");

const mockGeminiResponse = (value) => ({
  ok: true,
  status: 200,
  json: async () => ({
    candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }],
  }),
});

const documentaryScript = (wordsPerScene = 50) => ({
  scenes: Array.from({ length: 12 }, (_, index) => {
    const type = index === 0 ? "hook" : index === 11 ? "outro" : "point";
    const firstSentenceWords = Math.ceil(wordsPerScene / 2);
    const secondSentenceWords = wordsPerScene - firstSentenceWords;
    const sentence = (prefix, count) => Array.from(
      { length: count },
      (_, wordIndex) => `${prefix}${index}_${wordIndex}`,
    ).join(" ");
    return {
      type,
      storyBeat: `documented event ${index}`,
      vo: `${sentence("event", firstSentenceWords)}. ${sentence("consequence", secondSentenceWords)}.`,
    };
  }),
});

const narrativeArgs = {
  persona: "documentary storyteller",
  kind: "true-story",
  langName: "Kannada",
  facts: "Verified timeline and source notes.",
  category: { topicTag: "ನಿಜ ಕಥೆ", guidance: "A documented story.", accent: "#fff" },
  channelName: "ಜವಾರಿ ಆತ್ಮ",
  voice: "Kannada voice",
};

test("full true-story prompt requests chronological, documentary shot coverage", async (t) => {
  const originalFetch = globalThis.fetch;
  let requestBody;
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return mockGeminiResponse({ script: documentaryScript(), meta: {} });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  await geminiNarrative(narrativeArgs);

  const prompt = requestBody.contents[0].parts[0].text;
  assert.match(prompt, /12-16 scenes total/);
  assert.match(prompt, /600-750 words/);
  assert.match(prompt, /35-65 whitespace-separated narration words/);
  assert.match(prompt, /STRICT CHRONOLOGICAL ORDER/);
  assert.match(prompt, /cameraMove/);
  assert.match(prompt, /Include every consequential sourced detail/);
});

test("short documentary drafts get a source-grounded expansion before being accepted", async (t) => {
  const originalFetch = globalThis.fetch;
  const prompts = [];
  globalThis.fetch = async (_url, options) => {
    const requestBody = JSON.parse(options.body);
    prompts.push(requestBody.contents[0].parts[0].text);
    return mockGeminiResponse({
      script: documentaryScript(prompts.length === 1 ? 20 : 50),
      meta: {},
    });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const result = await geminiNarrative(narrativeArgs);

  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /quality gate rejected it/);
  assert.match(prompts[1], /Audit every factual claim against the research/);
  assert.equal(result.script.scenes.reduce((n, scene) => n + scene.vo.split(/\s+/).length, 0), 600);
});

test("documentary drafts that remain shallow are rejected instead of rendered", async (t) => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return mockGeminiResponse({ script: documentaryScript(20), meta: {} });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  await assert.rejects(
    () => geminiNarrative(narrativeArgs),
    /Documentary story rejected by quality gate after repair: .*total narration is 240 words/,
  );
  assert.equal(calls, 3);
});

test("honors a source-insufficient rejection without another repair attempt", async (t) => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return mockGeminiResponse(calls === 1
      ? { script: documentaryScript(20), meta: {} }
      : { reject: true, reason: "research lacks enough verified events" });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  await assert.rejects(
    () => geminiNarrative(narrativeArgs),
    /Gemini rejected the story: research lacks enough verified events/,
  );
  assert.equal(calls, 2);
});

test("storyboard repair preserves scene indexes and requests visuals only", async (t) => {
  const originalFetch = globalThis.fetch;
  let requestBody;
  const repaired = {
    scenes: [{
      index: 2,
      storyBeat: "ತನಿಖಾಧಿಕಾರಿ ದಾಖಲೆ ಪರಿಶೀಲಿಸುತ್ತಾರೆ",
      setting: "office",
      locationLabel: "ತನಿಖಾ ಕಚೇರಿ",
      camera: "close",
      cameraMove: "push-in",
      entities: [],
    }],
  };
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return mockGeminiResponse(repaired);
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const result = await geminiRepairStoryScenes({
    scenes: [{ index: 2, type: "point", narration: "The investigator examines the ledger." }],
    facts: "The source confirms the ledger was examined.",
    langName: "Kannada",
  });

  assert.deepEqual(result, repaired.scenes);
  const prompt = requestBody.contents[0].parts[0].text;
  assert.match(prompt, /Do not rewrite narration or change the event order/);
  assert.match(prompt, /Use only people, actions, places, animals, and props supported/);
  assert.match(prompt, /"cameraMove"/);
});
