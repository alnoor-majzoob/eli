import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { problemMessage } from "@/lib/api";

/** Render a React Query / API error with retry; renders nothing when no error. */
export function QueryError({
  error,
  onRetry,
  className = "py-4 text-sm text-destructive",
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <div role="alert" className={className}>
      <p>{problemMessage(error, t("common.error"))}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-2" onClick={() => onRetry()}>
          {t("common.retry")}
        </Button>
      ) : null}
    </div>
  );
}

/** Inline form/field error. */
export function FormError({ message, id }: { message?: string | null; id?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}
