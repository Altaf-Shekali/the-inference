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

test("full true-story prompt requests chronological, documentary shot coverage", async (t) => {
  const originalFetch = globalThis.fetch;
  let requestBody;
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return mockGeminiResponse({ script: { scenes: [] }, meta: {} });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  await geminiNarrative({
    persona: "documentary storyteller",
    kind: "true-story",
    langName: "Kannada",
    facts: "Verified timeline and source notes.",
    category: { topicTag: "ನಿಜ ಕಥೆ", guidance: "A documented story.", accent: "#fff" },
    channelName: "ಜವಾರಿ ಆತ್ಮ",
    voice: "Kannada voice",
  });

  const prompt = requestBody.contents[0].parts[0].text;
  assert.match(prompt, /12-16 scenes total/);
  assert.match(prompt, /600-750 words/);
  assert.match(prompt, /STRICT CHRONOLOGICAL ORDER/);
  assert.match(prompt, /cameraMove/);
  assert.match(prompt, /Include every consequential sourced detail/);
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
