/* eslint-disable @typescript-eslint/no-explicit-any */
import { api, ensureOk } from "@/lib/api";

export interface AssistantCitation {
  id: string;
  source?: string;
}

export interface AskEilResponse {
  answer: string;
  tool_log: { name: string; arguments: Record<string, any>; output: Record<string, any> }[];
  citations: AssistantCitation[];
}

export async function askEil(question: string): Promise<AskEilResponse> {
  return ensureOk(
    await api.POST("/api/v1/assistant/ask" as any, { body: { question } }),
    "Assistant request failed.",
  ) as AskEilResponse;
}
