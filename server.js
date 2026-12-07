const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

loadEnvFile();

const root = __dirname;
const port = Number(process.env.PORT || 4174);
const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const manifesto = fs.readFileSync(path.join(root, "manifesto.txt"), "utf8");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".json": "application/json; charset=utf-8",
};

function loadEnvFile() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([^#=]+?)\s*=\s*(.*?)\s*$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  }
}

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 100000) reject(new Error("Request body is too large."));
    });
    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}

async function handleChat(request, response) {
  if (!process.env.GEMINI_API_KEY) {
    sendJson(response, 500, { error: "GEMINI_API_KEY is not configured. Add your Gemini API key to .env." });
    return;
  }

  try {
    const body = JSON.parse(await readBody(request));
    if (!Array.isArray(body.contents) || body.contents.length === 0) {
      sendJson(response, 400, { error: "Conversation content cannot be empty." });
      return;
    }

    const geminiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: manifesto }],
        },
        contents: body.contents,
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              reply: { type: "STRING" },
              judgment: { type: "STRING" },
              evidence: { type: "ARRAY", items: { type: "STRING" } },
              uncertainty: { type: "STRING" },
              shouldContinue: { type: "BOOLEAN" },
              round: { type: "INTEGER" },
            },
            required: ["reply", "judgment", "evidence", "uncertainty", "shouldContinue", "round"],
          },
        },
      }),
    });
    const result = await geminiResponse.json();
    if (!geminiResponse.ok) {
      sendJson(response, geminiResponse.status, { error: result.error?.message || "Gemini API request failed." });
      return;
    }

    const rawText = result.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
    if (!rawText) {
      sendJson(response, 502, { error: "Gemini returned no displayable content." });
      return;
    }
    let structuredResult;
    try {
      structuredResult = JSON.parse(rawText);
    } catch {
      sendJson(response, 502, { error: "Gemini returned invalid JSON." });
      return;
    }
    if (typeof structuredResult.reply !== "string") {
      sendJson(response, 502, { error: "Gemini response is missing the reply field." });
      return;
    }
    sendJson(response, 200, structuredResult);
  } catch (error) {
    sendJson(response, 500, { error: error.message || "Server processing failed." });
  }
}

function serveFile(request, response, pathname) {
  const requestedPath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.resolve(root, `.${requestedPath}`);
  if (!filePath.startsWith(root) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  response.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(response);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host}`);
  if (url.pathname === "/api/chat" && request.method === "POST") {
    await handleChat(request, response);
    return;
  }
  if (request.method === "GET") {
    serveFile(request, response, decodeURIComponent(url.pathname));
    return;
  }
  response.writeHead(405);
  response.end("Method not allowed");
});

server.listen(port, () => {
  console.log(`Emerging world2 running at http://localhost:${port}`);
});