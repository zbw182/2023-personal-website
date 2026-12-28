import { getStore } from "@netlify/blobs";

const MAX_ENTRIES = 30;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

function sanitizeName(raw) {
  return String(raw || "Player")
    .replace(/[^\p{L}\p{N} _.-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16) || "Player";
}

function sanitizeWord(raw) {
  return String(raw || "")
    .replace(/[^a-zA-Z]/g, "")
    .toLowerCase()
    .slice(0, 14);
}

function sanitizeSeed(raw) {
  return String(raw || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 8);
}

export default async (req) => {
  const url = new URL(req.url);
  const store = getStore("word-hunt-leaderboard");

  if (req.method === "GET") {
    const size = url.searchParams.get("size") === "5" ? "5" : "4";
    const key = `scores_${size}`;
    const entries = (await store.get(key, { type: "json" })) || [];
    return json({ ok: true, size: Number(size), entries });
  }

  if (req.method === "POST") {
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "Invalid JSON" }, 400);
    }

    const size = String(body.size) === "5" ? "5" : "4";
    const score = Math.floor(Number(body.score) || 0);
    const words = Math.floor(Number(body.words) || 0);
    if (score <= 0 || score > 250000 || words < 0 || words > 500) {
      return json({ ok: false, error: "Invalid score" }, 400);
    }

    const entry = {
      id: String(body.id || "").slice(0, 32),
      name: sanitizeName(body.name),
      score,
      words,
      bestWord: sanitizeWord(body.bestWord),
      seed: sanitizeSeed(body.seed),
      ts: Date.now()
    };

    const key = `scores_${size}`;
    const existing = (await store.get(key, { type: "json" })) || [];
    existing.push(entry);
    existing.sort((a, b) => b.score - a.score || b.words - a.words || a.ts - b.ts);
    const trimmed = existing.slice(0, MAX_ENTRIES);

    await store.setJSON(key, trimmed);
    return json({ ok: true, size: Number(size), entry, entries: trimmed });
  }

  return json({ ok: false, error: "Method not allowed" }, 405);
};

export const config = {
  path: "/api/leaderboard"
};
