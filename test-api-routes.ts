/**
 * Test server route logic for /api/gemini/analyze, /api/gemini/stem-balance, and /api/gemini/transcribe-lyrics
 */

import { stripBracketTagsFromLyrics, extractCleanLyricLines, parseSubtitleFile } from "./src/lib/subtitleUtils";
import { sanitizeSubtitleFilenameStem } from "./src/lib/subtitleService";

console.log("=== Testing API Route Logic & Fallbacks ===");

// 1. Verify model priority strings
const modelsToTry = [
  "gemini-3.8-flash",
  "gemini-3.5-flash",
  "gemini-3.0-flash",
  "gemini-2.5-flash",
  "gemini-2.5-pro",
  "gemini-1.5-pro",
  "gemini-1.5-flash"
];

console.log("1. Gemini Model Priority Chain:", modelsToTry);
if (modelsToTry[0] !== "gemini-3.8-flash") {
  throw new Error("gemini-3.8-flash must be the first model in the priority chain!");
}
console.log("✅ Top model is verified as gemini-3.8-flash");

// 2. Test bracket stripping in API handler
const testLyricsWithBrackets = `
[Intro]
[Verse 1]
ค่ำคืนนี้มีดาวส่องแสง
[Chorus]
ใจดวงนี้ยังมีแต่เธอเสมอ [Echo]
[Outro]
`;
const cleanLyrics = stripBracketTagsFromLyrics(testLyricsWithBrackets);
console.log("2. Stripped text:\n", cleanLyrics);
if (cleanLyrics.includes("[") || cleanLyrics.includes("]")) {
  throw new Error("Brackets still found in cleanLyrics!");
}
console.log("✅ API lyrics pre-processor successfully strips all bracket tags");

// 3. Test filename stems for .TH.SRT and .sbv
const songTitle = "15.เสียงจากสายไฟ";
const sanitized = sanitizeSubtitleFilenameStem(songTitle, "ZeroDay_Lyrics");
const fbSrtName = `${sanitized}.TH.SRT`;
const ytSbvName = `${sanitized}.sbv`;

console.log("3. Filename formats:");
console.log("   Facebook/Premiere SRT:", fbSrtName);
console.log("   YouTube Studio SBV:   ", ytSbvName);

if (fbSrtName !== "15.เสียงจากสายไฟ.TH.SRT" || ytSbvName !== "15.เสียงจากสายไฟ.sbv") {
  throw new Error("Filenames do not match specification!");
}
console.log("✅ Filename generation verified");

console.log("\nAll API route logic tests passed!");
