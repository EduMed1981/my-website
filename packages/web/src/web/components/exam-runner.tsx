import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ChevronLeft, ChevronRight, Circle, Flag, XCircle } from "lucide-react";
import { Button, Loader, ProgressBar } from "./ui/primitives";
import { cn } from "../lib/utils";
import { orpc } from "../lib/api";
import {
  useExamAnswer,
  useExamDontKnow,
  useExamFinish,
  useExamInterrupt,
  useExamPostpone,
  useExamQuestion,
} from "../queries/exam";

export type ItemStatus = "open" | "answered" | "dontKnow" | "postponed";

export interface ExamStateView {
  status: "active" | "finished";
  participantName: string;
  total: number;
  remainingMs: number;
  running: boolean;
  items: Array<{ position: number; status: ItemStatus }>;
  result: { correct: number; total: number; percent: number } | null;
}

export function formatDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(s)}`;
}

interface RunnerProps {
  state: ExamStateView;
  stateUpdatedAt: number;
  onInterrupted: () => void;
}

export function ExamRunner({ state, stateUpdatedAt, onInterrupted }: RunnerProps) {
  const queryClient = useQueryClient();
  const [position, setPosition] = useState(() => {
    const firstOpen = state.items.find((i) => i.status === "open");
    return firstOpen ? firstOpen.position : 0;
  });
  const [selected, setSelected] = useState<string[]>([]);
  const [showUnanswered, setShowUnanswered] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!state.running) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [state.running]);
  const remaining = Math.max(
    0,
    state.remainingMs - (state.running ? now - stateUpdatedAt : 0),
  );

  // На нуле таймера просим сервер завершить симуляцию: он сам зафиксирует результат.
  useEffect(() => {
    if (remaining <= 0 && state.status === "active") {
      const id = window.setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: orpc.exam.state.queryKey() });
      }, 500);
      return () => window.clearTimeout(id);
    }
  }, [remaining, state.status, queryClient]);

  const question = useExamQuestion(position, true);
  const answer = useExamAnswer();
  const dontKnow = useExamDontKnow();
  const postpone = useExamPostpone();
  const interrupt = useExamInterrupt();
  const finish = useExamFinish();

  const itemStatus = state.items[position]?.status ?? "open";
  const revealed = itemStatus === "answered" || itemStatus === "dontKnow";
  const answeredCount = state.items.filter((i) => i.status === "answered" || i.status === "dontKnow").length;
  const openList = useMemo(
    () => state.items.filter((i) => i.status === "open" || i.status === "postponed"),
    [state.items],
  );
  const busy = answer.isPending || dontKnow.isPending || postpone.isPending;
  const error =
    (answer.error ?? dontKnow.error ?? postpone.error ?? interrupt.error ?? finish.error) as
      | { message?: string }
      | null;

  useEffect(() => {
    setSelected([]);
  }, [position]);

  const toggle = (letter: string) => {
    if (revealed) return;
    setSelected((prev) => (prev.includes(letter) ? prev.filter((l) => l !== letter) : [...prev, letter]));
  };

  const data = question.data;
  const reveal = data?.reveal ?? null;
  const verdict = reveal
    ? reveal.isCorrect
      ? { label: "Richtig", tone: "ok" as const }
      : itemStatus === "dontKnow"
        ? { label: "Nicht gewusst", tone: "bad" as const }
        : { label: "Falsch", tone: "bad" as const }
    : null;

  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center gap-x-8 gap-y-3 p-4">
        <div>
          <p className="text-[12px] uppercase tracking-wide text-muted-foreground">Verbleibende Zeit</p>
          <p
            className={cn(
              "font-mono text-[22px] tabular-nums",
              remaining <= 5 * 60 * 1000 ? "text-destructive" : "text-foreground",
            )}
          >
            {formatDuration(remaining)}
          </p>
        </div>
        <div>
          <p className="text-[12px] uppercase tracking-wide text-muted-foreground">Beantwortet</p>
          <p className="text-[22px] tabular-nums">
            {answeredCount} <span className="text-[15px] text-muted-foreground">von {state.total}</span>
          </p>
        </div>
        <div className="ml-auto text-right">
          <p className="text-[13px] text-muted-foreground">
            Frage {position + 1} von {state.total}
          </p>
          <ProgressBar value={(answeredCount / Math.max(1, state.total)) * 100} className="mt-2 w-48" />
        </div>
      </div>

      <div className="card p-6">
        {question.isLoading ? <Loader label="Frage wird geladen…" /> : null}
        {question.error ? (
          <p className="text-[14px] text-destructive">
            {(question.error as { message?: string }).message ?? "Die Frage konnte nicht geladen werden."}
          </p>
        ) : null}

        {data ? (
          <>
            <p className="whitespace-pre-line text-[17px] leading-relaxed">{data.stem}</p>
            {data.images.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-3">
                {data.images.map((src, i) => (
                  <img
                    key={i}
                    src={src}
                    alt={`Abbildung ${i + 1}`}
                    className="max-h-[360px] max-w-full rounded-control border border-border bg-white"
                  />
                ))}
              </div>
            ) : null}

            <div className="mt-6 space-y-2.5">
              {data.options.map((option) => {
                const chosen = revealed ? data.chosen.includes(option.letter) : selected.includes(option.letter);
                const isCorrect = reveal?.correct.includes(option.letter) ?? false;
                const wrongChoice = revealed && chosen && !isCorrect;
                return (
                  <button
                    key={option.letter}
                    type="button"
                    disabled={revealed || busy}
                    onClick={() => toggle(option.letter)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-control border px-4 py-3 text-left text-[15px] transition-colors",
                      !revealed && chosen && "border-primary bg-primary-soft",
                      !revealed && !chosen && "border-border bg-surface hover:border-primary",
                      revealed && isCorrect && "border-success bg-[#e7f2ec]",
                      wrongChoice && "border-destructive bg-[#fbeeec]",
                      revealed && !isCorrect && !wrongChoice && "border-border bg-surface opacity-70",
                      revealed && "cursor-default",
                    )}
                  >
                    <span className="mt-0.5 shrink-0">
                      {revealed ? (
                        isCorrect ? (
                          <CheckCircle2 className="size-4 text-success" strokeWidth={1.8} />
                        ) : wrongChoice ? (
                          <XCircle className="size-4 text-destructive" strokeWidth={1.8} />
                        ) : (
                          <Circle className="size-4 text-muted-foreground" strokeWidth={1.6} />
                        )
                      ) : (
                        <span
                          className={cn(
                            "flex size-4 items-center justify-center rounded-[4px] border",
                            chosen ? "border-primary bg-primary text-primary-foreground" : "border-border",
                          )}
                        >
                          {chosen ? <span className="text-[10px] leading-none">✓</span> : null}
                        </span>
                      )}
                    </span>
                    <span>
                      <span className="font-medium">{option.letter}) </span>
                      {option.text}
                    </span>
                  </button>
                );
              })}
            </div>

            {!revealed ? (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => answer.mutate({ position, chosen: selected })}
                  disabled={selected.length === 0 || busy}
                  loading={answer.isPending}
                >
                  Antworten
                </Button>
                <span className="text-[13px] text-muted-foreground">
                  Wähle alle zutreffenden Antworten und bestätige mit „Antworten“.
                </span>
              </div>
            ) : null}

            {reveal && verdict ? (
              <div className="mt-6 rounded-control border border-border p-4">
                <p
                  className={cn(
                    "text-[15px] font-medium",
                    verdict.tone === "ok" ? "text-success" : "text-destructive",
                  )}
                >
                  {verdict.label}
                </p>
                <p className="mt-2 text-[13px] text-muted-foreground">Richtig: {reveal.correct.join(", ")}</p>
                {reveal.explanation ? (
                  <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-foreground/85">
                    {reveal.explanation}
                  </p>
                ) : null}
              </div>
            ) : null}

            {itemStatus === "postponed" ? (
              <p className="mt-5 text-[13px] text-muted-foreground">
                Diese Frage ist als unbeantwortet markiert. Du kannst jederzeit antworten.
              </p>
            ) : null}
          </>
        ) : null}
      </div>

      {error?.message ? <p className="text-[13px] text-destructive">{error.message}</p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          onClick={() => setPosition((p) => Math.max(0, p - 1))}
          disabled={position === 0 || busy}
        >
          <ChevronLeft className="size-4" strokeWidth={1.6} />
          Zurück
        </Button>
        <Button
          variant="secondary"
          onClick={() => setPosition((p) => p + 1)}
          disabled={position >= state.total - 1 || itemStatus === "open" || busy}
        >
          Vor
          <ChevronRight className="size-4" strokeWidth={1.6} />
        </Button>
        <span className="mx-2 h-6 w-px bg-border" />
        <Button
          variant="secondary"
          onClick={() => dontKnow.mutate({ position })}
          disabled={revealed || busy}
          loading={dontKnow.isPending}
        >
          Nicht wissen
        </Button>
        <Button
          variant="secondary"
          onClick={() => postpone.mutate({ position })}
          disabled={revealed || itemStatus === "postponed" || busy}
          loading={postpone.isPending}
        >
          <Flag className="size-4" strokeWidth={1.6} />
          Als unbeantwortet markieren
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-5">
        <Button variant="ghost" onClick={() => setShowUnanswered((v) => !v)}>
          Unbeantwortete anzeigen ({openList.length})
        </Button>
        <Button
          variant="ghost"
          onClick={() => interrupt.mutate(undefined, { onSuccess: onInterrupted })}
          loading={interrupt.isPending}
        >
          Prüfung unterbrechen
        </Button>
        <span className="ml-auto" />
        <Button variant="danger" onClick={() => setConfirmFinish(true)}>
          Prüfung beenden
        </Button>
      </div>

      {confirmFinish ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="presentation"
          onKeyDown={(e) => e.key === "Escape" && !finish.isPending && setConfirmFinish(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="finish-dialog-text"
            className="card w-full max-w-[640px] p-8"
          >
            <p id="finish-dialog-text" className="text-[20px] leading-relaxed text-foreground">
              Bist du sicher, dass wir deine Prüfung auswerten, dein Ergebnis in Prozent berechnen und die Prüfung
              beenden sollen?
            </p>
            <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
              Du kannst diese Prüfung nur einmal ablegen. Mit „Ja“ wird die Prüfung beendet, und du kannst nie wieder
              zu ihr zurückkehren.
            </p>
            <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
              Wenn du eine Pause machen und später weitermachen möchtest, klicke auf „Prüfung unterbrechen“.
            </p>
            <div className="mt-8 flex flex-wrap justify-end gap-3">
              <Button variant="ghost" onClick={() => setConfirmFinish(false)} disabled={finish.isPending}>
                Nein
              </Button>
              <Button variant="danger" onClick={() => finish.mutate(undefined)} loading={finish.isPending}>
                Ja
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {showUnanswered ? (
        <div className="card p-4">
          <p className="mb-3 text-[13px] text-muted-foreground">
            Offene und als unbeantwortet markierte Fragen. Ein Klick springt zur Frage.
          </p>
          {openList.length === 0 ? (
            <p className="text-[14px]">Alle Fragen sind beantwortet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {openList.map((item) => (
                <button
                  key={item.position}
                  type="button"
                  onClick={() => setPosition(item.position)}
                  className={cn(
                    "rounded-control border px-3 py-1.5 text-[13px] tabular-nums transition-colors hover:border-primary",
                    item.position === position ? "border-primary bg-primary-soft" : "border-border bg-surface",
                  )}
                >
                  Frage {item.position + 1}
                  {item.status === "postponed" ? (
                    <span className="ml-1.5 text-muted-foreground">markiert</span>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
