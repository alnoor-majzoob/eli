import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { problemMessage } from "@/lib/api";
import { askEil, type AskEilResponse } from "@/lib/api/assistant";
import { useWorkItemLookup } from "@/lib/lookups";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  citations?: AskEilResponse["citations"];
}

export function AssistantPage() {
  const { t } = useTranslation();
  const { titleFor } = useWorkItemLookup();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    const question = input.trim();
    if (!question || busy) return;
    setInput("");
    setError(null);
    setMessages((prev) => [...prev, { role: "user", text: question }]);
    setBusy(true);
    try {
      const response = await askEil(question);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: response.answer, citations: response.citations },
      ]);
      if (Array.isArray(response.tool_log) && response.tool_log.length > 0) {
        const toolsUsed = response.tool_log.map((row) => row.name).join(", ");
        setMessages((prev) => [
          ...prev,
          { role: "assistant", text: t("assistant.toolsUsed") + ": " + toolsUsed },
        ]);
      }
    } catch (cause) {
      const msg = problemMessage(cause, t("common.error"));
      setError(msg);
      setMessages((prev) => [...prev, { role: "assistant", text: msg }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{t("assistant.title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("assistant.subtitle")}</p>
      </div>
      <Card className="flex h-[60vh] flex-col">
        <CardHeader>
          <CardTitle className="text-base">{t("assistant.chat")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col space-y-3 overflow-y-auto">
          {messages.length === 0 ? (
            <p className="text-sm text-muted-foreground" data-testid="assistant-empty">
              {t("assistant.empty")}
            </p>
          ) : null}
          {messages.map((message, index) => (
            <div
              key={index}
              data-testid="assistant-message"
              className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-lg px-4 py-2 text-sm ${
                  message.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                }`}
              >
                {message.text}
                {message.citations && message.citations.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    {message.citations.map((citation) => (
                      <Link key={citation.id} to={`/items/${citation.id}`} className="underline">
                        {titleFor(citation.id)}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          ))}
          {busy ? (
            <div className="flex justify-start" role="status" aria-busy="true" aria-live="polite">
              <div className="max-w-[85%] rounded-lg bg-muted px-4 py-3">
                <span className="sr-only">{t("common.loading")}</span>
                <div className="space-y-2">
                  <Skeleton className="h-3 w-40" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
        aria-busy={busy}
      >
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder={t("assistant.inputPlaceholder")}
          className="h-9 flex-1 rounded-md border bg-background px-3 text-sm"
          aria-label={t("assistant.inputPlaceholder")}
          disabled={busy}
        />
        <Button type="submit" size="sm" disabled={busy || !input.trim()} aria-busy={busy}>
          {t("assistant.send")}
        </Button>
      </form>
    </div>
  );
}
