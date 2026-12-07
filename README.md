# Emerging-world2

## Run locally

1. Copy `.env.example` to `.env`.
2. Set `GEMINI_API_KEY` in `.env`. Do not put the key in frontend files or commit `.env`.
3. Run `node server.js`.
4. Open http://localhost:4174.

The local server serves the website and proxies chat requests to Gemini through `/api/chat`, so the API key stays on the server. The institution's behavior is defined in `manifesto.txt`; Gemini returns structured JSON while the interface displays its `reply` field.