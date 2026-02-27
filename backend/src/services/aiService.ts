import OpenAI from "openai";
import { z } from "zod";
import { CanonicalCsvRow } from "./types";
import { logger } from "../utils/logger";
import { withRetry } from "../utils/retry";
import { RateLimiter } from "../utils/rateLimiter";

const scriptSchema = z.object({
  hook: z.string().min(1),
  problem: z.string().min(1),
  cause: z.string().min(1),
  solution: z.string().min(1),
  dosage: z.string().min(1),
  reasoning: z.string().min(1),
  closing: z.string().min(1)
});

export type ScriptJson = z.infer<typeof scriptSchema>;

const systemPrompt =
  "You are a veterinary communication expert writing simplified Hindi scripts for Indian dairy farmers. Use rural-friendly Hindi. Avoid jargon. Keep tone practical and confident. Make it easy to listen to in audio.";

const client = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 30000 })
  : null;

const limiter = new RateLimiter(250);
const allowTemplateFallback =
  (process.env.ALLOW_TEMPLATE_FALLBACK ?? "true").toLowerCase() === "true";

function getErrorCode(error: unknown): string {
  if (typeof error !== "object" || error === null) {
    return "";
  }

  const maybeCode = (error as { code?: unknown }).code;
  const maybeType = (error as { type?: unknown }).type;

  if (typeof maybeCode === "string") {
    return maybeCode;
  }

  if (typeof maybeType === "string") {
    return maybeType;
  }

  return "";
}

function getErrorStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null) {
    return null;
  }

  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : null;
}

function isNonRetryableOpenAIError(error: unknown): boolean {
  const code = getErrorCode(error);
  const status = getErrorStatus(error);

  return (
    code === "insufficient_quota" ||
    code === "invalid_api_key" ||
    status === 401
  );
}

function buildTemplateScript(row: CanonicalCsvRow): ScriptJson {
  const medicineLine = row.medicineName
    ? `${row.medicineName} का सही इस्तेमाल करें।`
    : "डॉक्टर की सलाह से सही दवा दें।";
  const dosageLine =
    row.dosage && row.dosage.trim().length > 0
      ? row.dosage
      : "मात्रा पशु के वजन और डॉक्टर की सलाह के अनुसार दें।";
  const notesLine =
    row.notes && row.notes.trim().length > 0
      ? row.notes
      : "साफ पानी, साफ चारा और आराम जरूर दें।";

  return scriptSchema.parse({
    hook: `${row.problemTitle} का आसान और तुरंत उपाय।`,
    problem: `${row.problemTitle} को हल्के में न लें, समय पर ध्यान दें।`,
    cause: "गलत खानपान, मौसम बदलाव या देखभाल की कमी से समस्या बढ़ सकती है।",
    solution: `${medicineLine} ${row.prescriptionText}`,
    dosage: dosageLine,
    reasoning: `समय पर इलाज से पशु जल्दी ठीक होता है और दूध उत्पादन सुरक्षित रहता है। ${notesLine}`,
    closing: "देर मत करें, लक्षण बढ़ें तो तुरंत नजदीकी पशु चिकित्सक से संपर्क करें।"
  });
}

function buildUserPrompt(row: CanonicalCsvRow): string {
  return [
    "Convert this prescription into structured short-format content.",
    "",
    "Return STRICT JSON:",
    "{",
    '  "hook": "",',
    '  "problem": "",',
    '  "cause": "",',
    '  "solution": "",',
    '  "dosage": "",',
    '  "reasoning": "",',
    '  "closing": ""',
    "}",
    "",
    "Rules:",
    "- Short punchy sentences",
    "- Spoken Hindi",
    "- Clear dosage instructions",
    "- Strong final advice",
    "- Do not mention AI",
    "- No markdown",
    "",
    "Prescription data:",
    `Title: ${row.problemTitle}`,
    `Prescription: ${row.prescriptionText}`,
    `Medicine: ${row.medicineName ?? ""}`,
    `Dosage: ${row.dosage ?? ""}`,
    `Notes: ${row.notes ?? ""}`
  ].join("\n");
}

export async function generateScript(row: CanonicalCsvRow): Promise<ScriptJson> {
  if (!client) {
    if (allowTemplateFallback) {
      logger.warn(
        `OPENAI_API_KEY missing; using template fallback for row ${row.rowNumber}`
      );
      return buildTemplateScript(row);
    }

    throw new Error("OPENAI_API_KEY is missing");
  }

  try {
    return await withRetry(
      async () => {
        const response = await limiter.schedule(() =>
          client.chat.completions.create({
            model: process.env.OPENAI_MODEL ?? "gpt-4.1-mini",
            temperature: 0.2,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: buildUserPrompt(row) }
            ]
          })
        );

        const raw = response.choices[0]?.message?.content;
        if (!raw) {
          throw new Error("Empty AI response content");
        }

        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch (error) {
          throw new Error(`AI returned non-JSON output: ${String(error)}`);
        }

        const validated = scriptSchema.safeParse(parsed);
        if (!validated.success) {
          throw new Error(
            `AI returned invalid schema: ${validated.error.issues
              .map((issue) => issue.message)
              .join(", ")}`
          );
        }

        return validated.data;
      },
      {
        maxAttempts: 3,
        delayMs: 1200,
        shouldRetry: (error) => !isNonRetryableOpenAIError(error),
        onRetry: (attempt, error) => {
          logger.warn(`AI generation retry ${attempt} for row ${row.rowNumber}`, error);
        }
      }
    );
  } catch (error) {
    if (allowTemplateFallback) {
      logger.warn(
        `AI unavailable; using template fallback for row ${row.rowNumber}`,
        error
      );
      return buildTemplateScript(row);
    }

    throw error;
  }
}
