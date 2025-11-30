// /**
//  * format/cliqCard.js
//  *
//  * Exports:
//  *   - buildCliqCard({ summary, key_decisions, action_items, pdf_url, demo_file_url })
//  *
//  * Builds a JSON payload suitable to post back to Zoho Cliq via the response_url.
//  * We return an `output` object (Zoho slash command-friendly) with `text` and a
//  * `card`-style representation. Adjust styling to your preference.
//  *
//  * Note: For production, you may want to use Cliq's Card SDK / message schema.
//  * This simple structure works for Zoho's slash command follow-ups and is
//  * readable inside the chat client (plain text + small action links).
//  */

// function bullets(arr) {
//   if (!arr || !arr.length) return "- None";
//   return arr.map(i => `- ${i}`).join("\n");
// }

// function shortify(text, n = 1000) {
//   if (!text) return "";
//   return text.length > n ? text.slice(0, n) + "..." : text;
// }

// function buildCliqCard({ summary, key_decisions, action_items, pdf_url, demo_file_url }) {
//   // Plain text output (fallback)
//   const plainText = [
//     "*Meeting Summary*",
//     "",
//     shortify(summary || "No summary available.", 1200),
//     "",
//     "*Key Decisions*",
//     bullets(key_decisions),
//     "",
//     "*Action Items*",
//     bullets(action_items),
//   ].join("\n");

//   // Card-like JSON that we send in `output` — Zoho will display `output.text`.
//   // We include helpful quick-links to the generated PDF and demo file if available.
//   const extras = [];
//   if (pdf_url) extras.push(`[Download PDF](${pdf_url})`);
//   // if (demo_file_url) extras.push(`[Demo Screenshot](${demo_file_url})`);

//   const footer = extras.length ? `\n\n${extras.join(" • ")}` : "";

//   const payload = {
//     output: {
//       // Zoho shows `text` in the channel; keep markdown-style for readability.
//       text: plainText + footer,
//       // For richer integrations you could include `embed` or `attachments`, but
//       // the simple `output.text` is widely supported and safe for contest demo.
//     },
//   };

//   return payload;
// }

// module.exports = { buildCliqCard };



/**
 * format/cliqCard.js
 * buildCliqCard now supports summaryId which creates an Email Summary link.
 */

function bullets(arr) {
  if (!arr || !arr.length) return "- None";
  return arr.map(i => `- ${i}`).join("\n");
}

function shortify(text, n = 1000) {
  if (!text) return "";
  return text.length > n ? text.slice(0, n) + "..." : text;
}

function buildCliqCard({ summary, key_decisions, action_items, pdf_url, demo_file_url, summaryId }) {
  const plainText = [
    "*Meeting Summary*",
    "",
    shortify(summary || "No summary available.", 1200),
    "",
    "*Key Decisions*",
    bullets(key_decisions),
    "",
    "*Action Items*",
    bullets(action_items),
  ].join("\n");

  const extras = [];
  if (pdf_url) extras.push(`[Download PDF](${pdf_url})`);

  if (summaryId) {
    const base = process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 5000}`;
    const emailFormUrl = `${base}/email-form?id=${encodeURIComponent(summaryId)}`;
    extras.push(`[Email Summary](${emailFormUrl})`);
  }

  // Do not include demo_file_url by default (keeps the card clean)
  const footer = extras.length ? `\n\n${extras.join(" • ")}` : "";

  return {
    output: {
      text: plainText + footer,
    },
  };
}

module.exports = { buildCliqCard };
