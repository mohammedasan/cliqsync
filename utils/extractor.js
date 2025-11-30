/**
 * utils/extractor.js
 *
 * Provides:
 *   - extractStructuredAI(transcript, options)
 *
 * Behavior:
 *   1) If GROQ API key provided in options.key, it will call GROQ to get a clean JSON
 *      with { summary, key_decisions, action_items }.
 *   2) If GROQ is not configured or fails, falls back to a lightweight heuristic:
 *      - Splits transcript into sentences/lines and finds candidate lines using keywords.
 *      - Produces a best-effort summary + arrays for key_decisions and action_items.
 *
 * Usage:
 *   const { extractStructuredAI } = require('./utils/extractor');
 *   const ai = await extractStructuredAI(transcript, { model: 'llama-3.1-8b-instant', key: process.env.GROQ_API_KEY });
 */

// const axios = require("axios");

// // small helper: naive short summary by selecting first 3 non-empty sentences
// function quickSummaryFromText(text) {
//   const sentences = text
//     .replace(/\n+/g, ". ")
//     .split(/(?<=[.?!])\s+/)
//     .map(s => s.trim())
//     .filter(Boolean);
//   if (sentences.length <= 3) return sentences.join(" ");
//   return sentences.slice(0, 3).join(" ");
// }

// function heuristicExtract(text) {
//   const lines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);

//   // find candidates for action items and decisions using keywords
//   const actionKeywords = /\b(action|todo|to do|please|assign|owner|will|shall|due|by)\b/i;
//   const decisionKeywords = /\b(decide|decision|agreed|agreement|final|conclude|concluded|decided)\b/i;

//   const action_candidates = [];
//   const decision_candidates = [];

//   for (const line of lines) {
//     if (actionKeywords.test(line) && action_candidates.length < 10) {
//       action_candidates.push(line);
//     } else if (decisionKeywords.test(line) && decision_candidates.length < 10) {
//       decision_candidates.push(line);
//     }
//   }

//   // If none found, fallback to simple heuristics:
//   if (action_candidates.length === 0) {
//     // pick lines with verbs and short length (likely tasks)
//     for (const line of lines) {
//       if (/\b(by|due|assign|should|please|will)\b/i.test(line) && action_candidates.length < 8) {
//         action_candidates.push(line);
//       }
//     }
//   }

//   if (decision_candidates.length === 0) {
//     // pick lines that contain 'decide' or 'we will' or 'we should'
//     for (const line of lines) {
//       if (/\b(we will|we should|decide|decided|agreed|agreement)\b/i.test(line) && decision_candidates.length < 6) {
//         decision_candidates.push(line);
//       }
//     }
//   }

//   // Normalize results: trim and dedupe
//   const unique = arr => Array.from(new Set(arr.map(s => s.trim()))).slice(0, 8);

//   return {
//     summary: quickSummaryFromText(text),
//     key_decisions: unique(decision_candidates).map(d => d),
//     action_items: unique(action_candidates).map(a => a),
//   };
// }

// async function callGroqForExtraction(transcript, model, key) {
//   if (!key) throw new Error("GROQ API key missing for callGroqForExtraction");

//   const endpoint = "https://api.groq.com/openai/v1/chat/completions";
//   const systemPrompt = `
// You are an assistant that extracts structured meeting outputs from transcripts.
// Return ONLY JSON in the exact shape:
// {
//   "summary": "...",            // short paragraph (3-6 sentences)
//   "key_decisions": ["..."],    // array of decision bullets (strings)
//   "action_items": ["..."]      // array of action item strings (owner if available)
// }
// Do not include any markdown or explanatory text. Return valid JSON only.
// `;

//   const userPrompt = `Transcript:\n${transcript}\n\nReturn only the JSON above.`;

//   const resp = await axios.post(
//     endpoint,
//     {
//       model: model || "llama-3.1-8b-instant",
//       messages: [
//         { role: "system", content: systemPrompt },
//         { role: "user", content: userPrompt },
//       ],
//       max_tokens: 800,
//       temperature: 0.12,
//     },
//     {
//       headers: {
//         Authorization: `Bearer ${key}`,
//         "Content-Type": "application/json",
//       },
//       timeout: 120000,
//     }
//   );

//   const content = resp.data?.choices?.[0]?.message?.content;
//   if (!content) throw new Error("Empty response from GROQ");

//   // Try parse JSON - robust to wrappers/backticks/markdown
//   try {
//     return JSON.parse(content);
//   } catch (err) {
//     const first = content.indexOf("{");
//     const last = content.lastIndexOf("}");
//     if (first === -1 || last === -1) throw err;
//     const jsonText = content.slice(first, last + 1);
//     return JSON.parse(jsonText);
//   }
// }

// /**
//  * Public function:
//  *   extractStructuredAI(transcript, options)
//  * options = { model, key }
//  *
//  * Returns: { summary, key_decisions: [], action_items: [] }
//  */
// async function extractStructuredAI(transcript, options = {}) {
//   const model = options.model || process.env.GROQ_MODEL || "llama-3.1-8b-instant";
//   const key = options.key || process.env.GROQ_API_KEY || "";

//   // Defensive: if transcript is short, just return quick heuristic
//   if (!transcript || transcript.trim().length < 40) {
//     return heuristicExtract(transcript || "");
//   }

//   // If GROQ API key present, attempt structured extraction
//   if (key) {
//     try {
//       const result = await callGroqForExtraction(transcript, model, key);

//       // guard for missing arrays
//       return {
//         summary: result.summary || quickSummaryFromText(transcript),
//         key_decisions: Array.isArray(result.key_decisions) ? result.key_decisions : [],
//         action_items: Array.isArray(result.action_items) ? result.action_items : [],
//       };
//     } catch (err) {
//       console.warn("⚠️ GROQ extraction failed in extractor.js:", err.message || err);
//       // fallthrough to heuristic
//     }
//   }

//   // Fallback heuristic extraction
//   return heuristicExtract(transcript);
// }

// module.exports = { extractStructuredAI };




const axios = require("axios");

function quickSummaryFromText(text) {
  const sentences = text
    .replace(/\n+/g, ". ")
    .split(/(?<=[.?!])\s+/)
    .map(s => s.trim())
    .filter(Boolean);
  if (sentences.length <= 3) return sentences.join(" ");
  return sentences.slice(0, 3).join(" ");
}

function heuristicExtract(text) {
  const lines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);

  const actionKeywords = /\b(action|todo|to do|please|assign|owner|will|shall|due|by)\b/i;
  const decisionKeywords = /\b(decide|decision|agreed|agreement|final|conclude|concluded|decided)\b/i;

  const action_candidates = [];
  const decision_candidates = [];

  for (const line of lines) {
    if (actionKeywords.test(line) && action_candidates.length < 10) {
      action_candidates.push(line);
    } else if (decisionKeywords.test(line) && decision_candidates.length < 10) {
      decision_candidates.push(line);
    }
  }

  if (action_candidates.length === 0) {
    for (const line of lines) {
      if (/\b(by|due|assign|should|please|will)\b/i.test(line) && action_candidates.length < 8) {
        action_candidates.push(line);
      }
    }
  }

  if (decision_candidates.length === 0) {
    for (const line of lines) {
      if (/\b(we will|we should|decide|decided|agreed|agreement)\b/i.test(line) && decision_candidates.length < 6) {
        decision_candidates.push(line);
      }
    }
  }

  const unique = arr => Array.from(new Set(arr.map(s => s.trim()))).slice(0, 8);

  return {
    summary: quickSummaryFromText(text),
    key_decisions: unique(decision_candidates).map(d => d),
    action_items: unique(action_candidates).map(a => a),
  };
}

async function callGroqForExtraction(transcript, model, key) {
  if (!key) throw new Error("GROQ API key missing for callGroqForExtraction");

  const endpoint = "https://api.groq.com/openai/v1/chat/completions";
  const systemPrompt = `
You are an assistant that extracts structured meeting outputs from transcripts.
Return ONLY JSON in the exact shape:
{
  "summary": "...",
  "key_decisions": ["..."],
  "action_items": ["..."]
}
Do not include any markdown or explanatory text. Return valid JSON only.
`;

  const userPrompt = `Transcript:\n${transcript}\n\nReturn only the JSON above.`;

  const resp = await axios.post(
    endpoint,
    {
      model: model || "llama-3.1-8b-instant",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 800,
      temperature: 0.12,
    },
    {
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      timeout: 120000,
    }
  );

  const content = resp.data?.choices?.[0]?.message?.content;
  if (!content) throw new Error("Empty response from GROQ");

  try {
    return JSON.parse(content);
  } catch (err) {
    const first = content.indexOf("{");
    const last = content.lastIndexOf("}");
    if (first === -1 || last === -1) throw err;
    const jsonText = content.slice(first, last + 1);
    return JSON.parse(jsonText);
  }
}

async function extractStructuredAI(transcript, options = {}) {
  const model = options.model || process.env.GROQ_MODEL || "llama-3.1-8b-instant";
  const key = options.key || process.env.GROQ_API_KEY || "";

  if (!transcript || transcript.trim().length < 40) {
    return heuristicExtract(transcript || "");
  }

  if (key) {
    try {
      const result = await callGroqForExtraction(transcript, model, key);
      return {
        summary: result.summary || quickSummaryFromText(transcript),
        key_decisions: Array.isArray(result.key_decisions) ? result.key_decisions : [],
        action_items: Array.isArray(result.action_items) ? result.action_items : [],
      };
    } catch (err) {
      console.warn("⚠️ GROQ extraction failed in extractor.js:", err.message || err);
    }
  }

  return heuristicExtract(transcript);
}

module.exports = { extractStructuredAI };
