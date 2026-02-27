import * as Speech from "expo-speech";
import { ScriptJson } from "../types";

let hindiVoiceIdentifier: string | undefined;

export async function resolveHindiVoice(): Promise<string | undefined> {
  if (hindiVoiceIdentifier !== undefined) {
    return hindiVoiceIdentifier;
  }

  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const voice = voices.find((item) => item.language?.toLowerCase().startsWith("hi"));
    hindiVoiceIdentifier = voice?.identifier;
    return hindiVoiceIdentifier;
  } catch {
    return undefined;
  }
}

export function buildNarrationSections(script: ScriptJson): Array<{ key: keyof ScriptJson; label: string; text: string }> {
  return [
    { key: "hook", label: "Hook", text: script.hook },
    { key: "problem", label: "Problem", text: script.problem },
    { key: "cause", label: "Cause", text: script.cause },
    { key: "solution", label: "Solution", text: script.solution },
    { key: "dosage", label: "Dosage", text: script.dosage },
    { key: "reasoning", label: "Reasoning", text: script.reasoning },
    { key: "closing", label: "Closing", text: script.closing }
  ];
}

export function stopNarration(): void {
  Speech.stop();
}
