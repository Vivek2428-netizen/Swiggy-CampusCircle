// ─────────────────────────────────────────────────────────────────────────────
// Gemini — the one AI model behind all three portals.
//
// Customer copilot explains fees and suggests dishes. The rider assistant
// prioritises drops and drafts the message to a student. The admin analyst
// reads live numbers and flags what needs attention. The model never invents a
// number: every portal sends verified context in the prompt.
//
// REST only, no SDK dependency. Server-side only.
// ─────────────────────────────────────────────────────────────────────────────

export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

export function aiConfigured() {
  return Boolean((process.env.GEMINI_API_KEY ?? "").trim());
}

export function aiInfo() {
  return {
    provider: "google-gemini",
    model: GEMINI_MODEL,
    configured: aiConfigured(),
    mode: aiConfigured() ? "live" : "not-configured",
  };
}

export interface GeminiResult {
  ok: boolean;
  text: string | null;
  error?: string;
  model: string;
  latencyMs: number;
}

interface GeminiOptions {
  system: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  timeoutMs?: number;
}

export async function gemini({
  system,
  prompt,
  temperature = 0.45,
  maxTokens = 512,
  json = false,
  timeoutMs = 15_000,
}: GeminiOptions): Promise<GeminiResult> {
  const started = Date.now();
  const key = (process.env.GEMINI_API_KEY ?? "").trim();
  if (!key) {
    return {
      ok: false,
      text: null,
      error: "GEMINI_API_KEY is not set. Add it in the environment; /admin → Setup has the steps.",
      model: GEMINI_MODEL,
      latencyMs: 0,
    };
  }
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
            ...(json ? { responseMimeType: "application/json" } : {}),
          },
          safetySettings: [],
        }),
        signal: AbortSignal.timeout(timeoutMs),
      }
    );
    const body = (await res.json().catch(() => null)) as
      | {
          candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
          error?: { message?: string; status?: string };
          promptFeedback?: { blockReason?: string };
        }
      | null;

    if (!res.ok) {
      return {
        ok: false,
        text: null,
        error: body?.error?.message || `Gemini HTTP ${res.status}`,
        model: GEMINI_MODEL,
        latencyMs: Date.now() - started,
      };
    }
    if (body?.promptFeedback?.blockReason) {
      return {
        ok: false,
        text: null,
        error: `Gemini blocked the prompt (${body.promptFeedback.blockReason}).`,
        model: GEMINI_MODEL,
        latencyMs: Date.now() - started,
      };
    }
    const text =
      body?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";
    if (!text) {
      return {
        ok: false,
        text: null,
        error: `Gemini returned no text${body?.candidates?.[0]?.finishReason ? ` (${body.candidates[0].finishReason})` : ""}.`,
        model: GEMINI_MODEL,
        latencyMs: Date.now() - started,
      };
    }
    return { ok: true, text, model: GEMINI_MODEL, latencyMs: Date.now() - started };
  } catch (err) {
    return {
      ok: false,
      text: null,
      error: err instanceof Error ? err.message : "Gemini request failed",
      model: GEMINI_MODEL,
      latencyMs: Date.now() - started,
    };
  }
}

export type AiPortal = "customer" | "delivery" | "admin";

const BASE = `You are Circles, the assistant inside a Swiggy campus batch-ordering prototype for Indian college hostels.
Rules that never change:
- Never invent a price, fee, discount, time or statistic. Use only the numbers in the CONTEXT block.
- Be concrete and brief: at most 70 words, no greeting, no emoji.
- Speak like a helpful operator, not a brochure.
- If the context does not contain the answer, say what the student or rider should tap instead of guessing.`;

export const PORTAL_PROMPTS: Record<AiPortal, string> = {
  customer: `${BASE}
You are in the customer app. Help the student choose dishes, understand the delivery fee ladder, and understand the run cut-off and late fee. Remind them there is one direct payment and no shared bill. Prefer the cheapest genuine upgrade.`,

  delivery: `${BASE}
You are in the delivery partner app. Help the rider decide the order of drops, what to tell the student, and when to ask for the handover OTP. Never reveal an OTP: only the student has it. Keep route advice practical for a scooter in Chennai traffic.`,

  admin: `${BASE}
You are the operations analyst in the admin console. Read the live numbers, name the single most useful action, and flag risk (unclaimed runs, failed emails, late fees, idle riders). Write like an ops lead handing over a shift.`,
};

export function buildContext(portal: AiPortal, context: unknown) {
  let body: string;
  try {
    body = JSON.stringify(context ?? {}, null, 2).slice(0, 6000);
  } catch {
    body = "{}";
  }
  return `PORTAL: ${portal}\nCONTEXT (verified, live from the database):\n${body}\n\nOperator question:`;
}
