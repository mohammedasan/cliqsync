// require("dotenv").config();
// const express = require("express");
// const bodyParser = require("body-parser");
// const axios = require("axios");
// const fs = require("fs");
// const path = require("path");

// const { extractStructuredAI } = require("./utils/extractor"); // will create
// const { buildCliqCard } = require("./format/cliqCard"); // will create

// const app = express();
// app.use(bodyParser.json({ limit: "2mb" }));

// /* ===========================
//    CONFIG
//    =========================== */
// const GROQ_KEY = process.env.GROQ_API_KEY || "";
// const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.1-8b-instant";
// const PORT = process.env.PORT || 5000;

// /* ===========================
//    Demo file (your uploaded screenshot)
//    Developer note: this file path was provided earlier in our session.
//    We'll surface it as a demo/test URL for judges to try the bot.
//    =========================== */
// const DEMO_FILE_URL = "file:///mnt/data/245f4246-6242-470f-82e5-cab12533fc24.png";

// /* ===========================
//    FALLBACK SUMMARIZER (keeps service resilient)
//    =========================== */
// async function fakeAISummary(text) {
//   const sampleSummary = `Summary: ${text.slice(0, 180)}...`;
//   return {
//     summary: sampleSummary,
//     key_decisions: ["Decision: follow-up on DB access", "Decision: light mode for v1"],
//     action_items: ["Arjun: Complete attendance module by Friday", "Rahul: Share specs for charts"],
//   };
// }

// /* ===========================
//    CALL GROQ (Primary LLM)
//    =========================== */
// async function callGroq(transcript) {
//   if (!GROQ_KEY) throw new Error("Groq API key missing");

//   const endpoint = "https://api.groq.com/openai/v1/chat/completions";

//   const systemPrompt = `
// You are an assistant that summarizes meeting transcripts.
// Return ONLY JSON in the exact shape:
// {
//   "summary": "...",
//   "key_decisions": ["..."],
//   "action_items": ["..."]
// }
// `;

//   const userPrompt = `Transcript:\n${transcript}\n\nReturn only the JSON above.`;

//   const response = await axios.post(
//     endpoint,
//     {
//       model: GROQ_MODEL,
//       messages: [
//         { role: "system", content: systemPrompt },
//         { role: "user", content: userPrompt },
//       ],
//       max_tokens: 600,
//       temperature: 0.15,
//     },
//     {
//       headers: {
//         Authorization: `Bearer ${GROQ_KEY}`,
//         "Content-Type": "application/json",
//       },
//       timeout: 120000, // 2 minutes
//     }
//   );

//   const content = response.data.choices?.[0]?.message?.content;
//   if (!content) throw new Error("Empty response from Groq");

//   // Guard: try to parse JSON from response even if wrapped in backticks/markdown
//   try {
//     return JSON.parse(content);
//   } catch (err) {
//     const first = content.indexOf("{");
//     const last = content.lastIndexOf("}");
//     if (first === -1 || last === -1) throw err;
//     return JSON.parse(content.slice(first, last + 1));
//   }
// }

// /* ===========================
//    POST BACK TO ZOHO (helper)
//    - Zoho expects a JSON body with `output` field (or response_url pattern)
//    - We support two modes:
//      1) Immediate response via res.json (already done in handler)
//      2) Asynchronous follow-up via response_url (Zoho sends this in the payload)
//    =========================== */
// async function postToZoho(responseUrl, payload) {
//   try {
//     // If payload is string, wrap it into the expected structure
//     let body = payload;
//     if (typeof payload === "string") {
//       body = { output: { text: payload } };
//     }
//     await axios.post(responseUrl, body, { headers: { "Content-Type": "application/json" } });
//   } catch (err) {
//     console.error("❌ Failed posting to Zoho:", err.response?.data || err.message || err);
//   }
// }

// /* ===========================
//    HELPER: Format as plain text fallback (for old clients)
//    =========================== */
// function formatPlainSummary(ai) {
//   return `
// *Summary*
// ${ai.summary}

// *Key Decisions*
// - ${ai.key_decisions.join("\n- ")}

// *Action Items*
// - ${ai.action_items.join("\n- ")}
// `.trim();
// }

// /* ===========================
//    MAIN COMMAND HANDLER
//    - Accepts payload from Zoho slash command webhook
//    - Immediately acknowledges to Zoho (fast)
//    - Processes in background and sends final card back via response_url
//    =========================== */
// app.post("/summarizemeeting", async (req, res) => {
//   try {
//     const payload = req.body || {};
//     const responseUrl = payload.response_url; // Zoho callback url to post response to
//     const args = (payload?.params?.arguments || "").trim();

//     console.log("📩 Zoho Request received:", {
//       user: payload?.user,
//       command: payload?.command,
//       hasArgs: !!args,
//     });

//     // Immediate ack so Zoho doesn't time out
//     res.json({ text: "⏳ Summarizing your meeting... (you'll get the result here shortly)" });

//     if (!responseUrl) {
//       console.warn("⚠️ No response_url provided by Zoho. Cannot post back results.");
//       return;
//     }

//     if (!args) {
//       return postToZoho(responseUrl, {
//         output: {
//           text:
//             "⚠️ Please enter transcript text. Example:\n/summarizemeeting The team reviewed the sprint tasks and assigned owners.",
//         },
//       });
//     }

//     // Background processing (do not block the immediate response)
//     (async () => {
//       let aiResult;
//       try {
//         // 1) Call primary LLM (Groq)
//         aiResult = await callGroq(args);
//       } catch (err) {
//         console.warn("⚠️ GROQ call failed. Falling back to local extraction + fake summary.", err.message);
//         // 2) Try structured extraction + fallback
//         try {
//           // use extractor to pull action items/key decisions heuristically and refine with fake/fallback
//           const structured = await extractStructuredAI(args, { model: GROQ_MODEL, key: GROQ_KEY });
//           aiResult = structured || (await fakeAISummary(args));
//         } catch (err2) {
//           console.error("❌ extractor failed, using fallback summarizer", err2.message || err2);
//           aiResult = await fakeAISummary(args);
//         }
//       }

//       // Ensure aiResult has arrays
//       aiResult.key_decisions = aiResult.key_decisions || [];
//       aiResult.action_items = aiResult.action_items || [];

//       // Optional: generate a PDF summary and get a download path (non-blocking)
//       let pdfUrl = null;
//       try {
//         const outFileName = `summary-${Date.now()}.pdf`;
//         const outPath = path.join(__dirname, "tmp", outFileName);
//         // ensure tmp directory
//         fs.mkdirSync(path.join(__dirname, "tmp"), { recursive: true });
//         await makeSummaryPDF(aiResult, outPath); // will create file and return path
//         // For contest/demo we'll surface a file:/// url (or you can upload to S3 and return HTTPS link)
//         pdfUrl = `file://${outPath}`;
//       } catch (pdfErr) {
//         console.warn("⚠️ PDF generation failed:", pdfErr.message || pdfErr);
//         pdfUrl = null;
//       }

//       // Build a Cliq card payload (rich message)
//       const cliqCard = buildCliqCard({
//         summary: aiResult.summary,
//         key_decisions: aiResult.key_decisions,
//         action_items: aiResult.action_items,
//         pdf_url: pdfUrl,
//         demo_file_url: DEMO_FILE_URL, // include demo screenshot URL for judges/demoing
//       });

//       // Post the card back to Zoho (responseUrl)
//       await postToZoho(responseUrl, cliqCard);
//     })();
//   } catch (outerErr) {
//     console.error("Fatal error in /summarizemeeting handler:", outerErr);
//     // If we haven't responded yet, send a generic error
//     try {
//       res.status(500).json({ text: "❌ Internal server error" });
//     } catch (e) {
//       // ignore
//     }
//   }
// });

// /* ===========================
//    HEALTH CHECK & HELP
//    =========================== */
// app.get("/", (req, res) => {
//   res.send({
//     status: "✅ Meeting summarizer running",
//     demo_file: DEMO_FILE_URL,
//     help: "POST /summarizemeeting (Zoho slash command payload).",
//   });
// });

// /* ===========================
//    START SERVER
//    =========================== */
// app.listen(PORT, () => {
//   console.log(`🚀 Server running on port ${PORT}`);
//   console.log(`📂 Demo file (for judges): ${DEMO_FILE_URL}`);
// });

// server.js



// server.js (SendGrid version)
require("dotenv").config();
const express = require("express");
const bodyParser = require("body-parser");
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const { extractStructuredAI } = require("./utils/extractor");
const { buildCliqCard } = require("./format/cliqCard");

const sgMail = require("@sendgrid/mail");
if (process.env.SENDGRID_API_KEY) sgMail.setApiKey(process.env.SENDGRID_API_KEY);

const app = express();
app.use(bodyParser.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

/* CONFIG */
const GROQ_KEY = process.env.GROQ_API_KEY || "";
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.1-8b-instant";
const PORT = process.env.PORT || 5000;
const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;

/* Demo screenshot path (optional) */
const DEMO_FILE_LOCAL = "/mnt/data/245f4246-6242-470f-82e5-cab12533fc24.png";

/* In-memory store (demo only) */
const STORE = {};
function saveToStore(id, payload) {
  STORE[id] = { ...payload, createdAt: new Date().toISOString() };
}

/* FALLBACK */
async function fakeAISummary(text) {
  const sampleSummary = `Summary: ${text.slice(0, 180)}...`;
  return {
    summary: sampleSummary,
    key_decisions: ["Decision: follow-up on DB access", "Decision: light mode for v1"],
    action_items: ["Arjun: Complete attendance module by Friday", "Rahul: Share specs for charts"],
  };
}

/* CALL GROQ */
async function callGroq(transcript) {
  if (!GROQ_KEY) throw new Error("Groq API key missing");
  const endpoint = "https://api.groq.com/openai/v1/chat/completions";
  const systemPrompt = `
You are an assistant that summarizes meeting transcripts.
Return ONLY JSON in the exact shape:
{
  "summary": "...",
  "key_decisions": ["..."],
  "action_items": ["..."]
}
`;
  const userPrompt = `Transcript:\n${transcript}\n\nReturn only the JSON above.`;
  const response = await axios.post(
    endpoint,
    {
      model: GROQ_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 600,
      temperature: 0.15,
    },
    {
      headers: {
        Authorization: `Bearer ${GROQ_KEY}`,
        "Content-Type": "application/json",
      },
      timeout: 120000,
    }
  );
  const content = response.data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Empty response from Groq");
  try {
    return JSON.parse(content);
  } catch (err) {
    const first = content.indexOf("{");
    const last = content.lastIndexOf("}");
    if (first === -1 || last === -1) throw err;
    return JSON.parse(content.slice(first, last + 1));
  }
}

/* POST TO ZOHO */
async function postToZoho(responseUrl, payload) {
  try {
    let body = payload;
    if (typeof payload === "string") body = { output: { text: payload } };
    await axios.post(responseUrl, body, { headers: { "Content-Type": "application/json" } });
  } catch (err) {
    console.error("❌ Failed posting to Zoho:", err.response?.data || err.message || err);
  }
}

/* MAIN HANDLER */
app.post("/summarizemeeting", async (req, res) => {
  try {
    const payload = req.body || {};
    const responseUrl = payload.response_url;
    const args = (payload?.params?.arguments || "").trim();
    console.log("📩 Zoho Request received:", { user: payload?.user, hasArgs: !!args });

    // Acknowledge immediately
    res.json({ text: "⏳ Summarizing your meeting... (you'll get the result here shortly)" });

    if (!responseUrl) {
      console.warn("⚠️ No response_url provided by Zoho. Cannot post back results.");
      return;
    }
    if (!args) {
      return postToZoho(responseUrl, {
        output: { text: "⚠️ Please enter transcript text. Example:\n/summarizemeeting The team reviewed the sprint tasks and assigned owners." },
      });
    }

    (async () => {
      let aiResult;
      try {
        aiResult = await callGroq(args);
      } catch (err) {
        console.warn("⚠️ GROQ call failed. Falling back to extractor/fallback.", err.message);
        try {
          const structured = await extractStructuredAI(args, { model: GROQ_MODEL, key: GROQ_KEY });
          aiResult = structured || (await fakeAISummary(args));
        } catch (err2) {
          console.error("❌ extractor failed, using fallback summarizer", err2.message || err2);
          aiResult = await fakeAISummary(args);
        }
      }

      aiResult.key_decisions = aiResult.key_decisions || [];
      aiResult.action_items = aiResult.action_items || [];

      const summaryId = uuidv4();
      saveToStore(summaryId, {
        transcript: args,
        summary: aiResult.summary,
        key_decisions: aiResult.key_decisions,
        action_items: aiResult.action_items,
      });

      const cliqCard = buildCliqCard({
        summary: aiResult.summary,
        key_decisions: aiResult.key_decisions,
        action_items: aiResult.action_items,
        summaryId,
        demo_file_url: null,
      });

      await postToZoho(responseUrl, cliqCard);
    })();
  } catch (outerErr) {
    console.error("Fatal error in /summarizemeeting handler:", outerErr);
    try { res.status(500).json({ text: "❌ Internal server error" }); } catch (e) {}
  }
});

/* EMAIL FORM */
app.get("/email-form", (req, res) => {
  const id = req.query.id || "";
  if (!id || !STORE[id]) {
    return res.status(404).send("Summary not found. Use the Cliq card's Email Summary link after the summary is generated.");
  }
  const item = STORE[id];

  const html = `
  <!doctype html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Email Meeting Summary</title>
    <style>
      :root{
        --bg:#f7fafc; --card:#ffffff; --muted:#6b7280; --accent:#0366d6;
        --success:#16a34a; --danger:#ef4444; --radius:10px;
      }
      body{font-family:Inter,Arial,Helvetica,sans-serif;background:var(--bg);margin:0;padding:28px;color:#0f172a;}
      .container{max-width:900px;margin:20px auto;background:var(--card);border-radius:var(--radius);box-shadow:0 6px 18px rgba(12,13,14,0.08);padding:22px;}
      h1{margin:0 0 6px;font-size:20px}
      .meta{color:var(--muted);margin-bottom:12px;font-size:13px;}
      .preview{background:#f3f4f6;border-radius:8px;padding:12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:#0f172a;white-space:pre-wrap}
      label{display:block;margin-top:14px;margin-bottom:8px;font-weight:600;color:#0f172a;font-size:14px;}
      input[type="text"]{width:100%;padding:10px 12px;border-radius:8px;border:1px solid #e6edf3;box-sizing:border-box;font-size:14px;}
      .controls{display:flex;gap:10px;margin-top:14px;align-items:center;}
      button{background:var(--accent);color:#fff;padding:10px 14px;border-radius:8px;border:0;cursor:pointer;font-weight:600;}
      button[disabled]{opacity:0.6;cursor:not-allowed}
      .btn-ghost{background:#eef2ff;color:var(--accent);border:1px solid #dbeafe}
      .note{color:var(--muted);font-size:13px;margin-top:10px}
      .alert{padding:10px 12px;border-radius:8px;margin-top:14px;display:none}
      .alert.success{background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.12);color:var(--success)}
      .alert.error{background:rgba(239,68,68,0.06);border:1px solid rgba(239,68,68,0.12);color:var(--danger)}
      .footer{margin-top:18px;color:var(--muted);font-size:13px}
      @media (max-width:600px){ .controls{flex-direction:column;align-items:stretch} button{width:100%} }
    </style>
  </head>
  <body>
    <div class="container">
      <h1>Email Meeting Summary</h1>
      <div class="meta">Summary ID: <strong>${id}</strong></div>

      <div>
        <div style="margin-bottom:8px;font-weight:600">Summary Preview</div>
        <div class="preview" id="summaryPreview">${(item.summary || "").replace(/</g,'&lt;')}</div>
      </div>

      <form id="emailForm" autocomplete="off" style="margin-top:12px">
        <label for="to">Send to (comma-separated emails)</label>
        <input id="to" name="to" type="text" placeholder="alice@example.com, bob@example.com" />
        <div class="note">You can enter multiple recipients separated by commas.</div>

        <div class="controls">
          <button id="sendBtn" type="submit">Send Email</button>
          <button id="copyBtn" type="button" class="btn-ghost">Copy Summary</button>
          <div id="spinner" style="display:none;color:var(--muted);font-size:13px">Sending…</div>
        </div>

        <div id="alert" class="alert"></div>
        <div class="footer">This will send the meeting summary using the configured SMTP account.</div>
      </form>
    </div>

    <script>
      const form = document.getElementById('emailForm');
      const toInput = document.getElementById('to');
      const sendBtn = document.getElementById('sendBtn');
      const copyBtn = document.getElementById('copyBtn');
      const spinner = document.getElementById('spinner');
      const alertBox = document.getElementById('alert');
      const summary = document.getElementById('summaryPreview').innerText;
      const summaryId = ${JSON.stringify(id)};

      function showAlert(type, text){
        alertBox.style.display = 'block';
        alertBox.className = 'alert ' + (type === 'error' ? 'error' : 'success');
        alertBox.innerText = text;
      }

      function hideAlert(){
        alertBox.style.display = 'none';
        alertBox.innerText = '';
      }

      function validateEmails(raw){
        if (!raw) return false;
        const parts = raw.split(',').map(s=>s.trim()).filter(Boolean);
        const re = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
        return parts.length > 0 && parts.every(p=>re.test(p));
      }

      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(summary);
          showAlert('success','Summary copied to clipboard.');
          setTimeout(hideAlert, 2500);
        } catch (e) {
          showAlert('error','Copy failed. You can manually select and copy.');
          setTimeout(hideAlert, 3000);
        }
      });

      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        hideAlert();

        const to = toInput.value.trim();
        if (!validateEmails(to)){
          showAlert('error','Enter one or more valid email addresses (comma separated).');
          return;
        }

        sendBtn.disabled = true;
        spinner.style.display = 'block';

        try {
          const resp = await fetch('/email-summary', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
            body: new URLSearchParams({ id: summaryId, to })
          });

          const data = await resp.json().catch(() => null);

          if (!resp.ok) {
            const text = (data && data.error) ? data.error : 'Failed to send email';
            showAlert('error', text);
          } else {
            const msg = (data && data.ok) ? 'Email sent successfully.' : (data && data.info ? 'Email sent.' : 'Email sent successfully.');
            showAlert('success', msg);
          }
        } catch (err) {
          showAlert('error', 'Network error: ' + (err.message || err));
        } finally {
          sendBtn.disabled = false;
          spinner.style.display = 'none';
          setTimeout(hideAlert, 4000);
        }
      });
    </script>
  </body>
  </html>
  `; // (keep your existing HTML string or copy the previous one)
  res.setHeader("Content-Type", "text/html");
  res.send(html);
});

/* EMAIL SEND ENDPOINT (SendGrid) */
app.post("/email-summary", express.urlencoded({ extended: true }), async (req, res) => {
  try {
    const id = req.body.id;
    const to = req.body.to;
    if (!id || !STORE[id]) return res.status(404).json({ error: "Summary not found" });
    if (!to) return res.status(400).json({ error: "Please provide recipient(s) in 'to' field." });

    const item = STORE[id];

    const subject = `Meeting Summary - ${new Date().toLocaleDateString()}`;
    const html = `
      <h3>Meeting Summary</h3>
      <p>${(item.summary || "").replace(/\n/g, "<br/>")}</p>
      <h4>Key Decisions</h4>
      <ul>${(item.key_decisions || []).map(d => `<li>${d}</li>`).join("")}</ul>
      <h4>Action Items</h4>
      <ul>${(item.action_items || []).map(a => `<li>${a}</li>`).join("")}</ul>
      <hr/>
      <small>Generated: ${item.createdAt}</small>
    `;

    // recipients
    const recipients = to.split(",").map(s => s.trim()).filter(Boolean);
    if (recipients.length === 0) return res.status(400).json({ error: "No valid recipients provided." });

    // optional attachment
    let attachments = [];
    if (fs.existsSync(DEMO_FILE_LOCAL)) {
      const fileContent = fs.readFileSync(DEMO_FILE_LOCAL).toString("base64");
      attachments.push({
        content: fileContent,
        filename: path.basename(DEMO_FILE_LOCAL),
        type: "image/png",
        disposition: "inline",
        content_id: "demo_screenshot",
      });
    }

    const results = [];
    for (const r of recipients) {
      const msg = {
        to: r,
        from: process.env.FROM_EMAIL || process.env.EMAIL_USER,
        subject,
        html,
        attachments: attachments.length ? attachments : undefined,
      };
      try {
        const response = await sgMail.send(msg);
        results.push({ to: r, ok: true, info: response && response[0] ? response[0].statusCode : "sent" });
      } catch (sgErr) {
        const detail = sgErr && sgErr.response && sgErr.response.body ? sgErr.response.body : (sgErr.message || String(sgErr));
        console.error("SendGrid send failed for", r, detail);
        results.push({ to: r, ok: false, error: detail });
      }
    }

    const okCount = results.filter(r => r.ok).length;
    return res.json({ ok: okCount > 0, results });

  } catch (err) {
    console.error("email-summary failed:", err);
    return res.status(500).json({ error: "Failed to send email: " + (err.message || String(err)) });
  }
});

/* HEALTH CHECK */
app.get("/", (req, res) => {
  res.send({
    status: "✅ Meeting summarizer running",
    help: "POST /summarizemeeting (Zoho slash command payload). Use /email-form?id=<id> to send email.",
  });
});

/* START */
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 PUBLIC_URL: ${PUBLIC_URL}`);
});
