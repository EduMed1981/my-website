import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { KeyRound } from "lucide-react";
import { Button, Loader } from "../components/ui/primitives";
import { ExamRunner, type ExamStateView } from "../components/exam-runner";
import { ExamResult } from "./exam";
import { getExamToken, orpc, setExamToken } from "../lib/api";
import { setExamLeaveGuard } from "../lib/exam-guard";
import { useExamInterrupt, useExamStartOwn, useExamState } from "../queries/exam";

/** Prüfung für Studierende mit Video-Zugang: ohne Prüfungscode, eine Simulation pro Person. */
export default function SimulationPage() {
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const startOwn = useExamStartOwn();
  const [ready, setReady] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = useExamState(ready);
  const interrupt = useExamInterrupt();
  const started = useRef(false);

  const start = async () => {
    setError(null);
    setInterrupted(false);
    try {
      const data = await startOwn.mutateAsync({});
      setExamToken(data.token);
      queryClient.setQueryData(orpc.exam.state.queryKey(), data.state);
      setReady(true);
    } catch (err) {
      setReady(false);
      setError((err as { message?: string }).message ?? "Die Prüfung konnte nicht gestartet werden.");
    }
  };

  // Гард от двойного вызова в StrictMode: один старт при открытии страницы.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Токен истёк или не действителен: показываем старт заново.
  // Ошибка, оставшаяся от паузы (токен уже сброшен), не должна показываться при новом старте.
  useEffect(() => {
    if (!ready) return;
    const code = (state.error as { code?: string } | null)?.code;
    if (code === "UNAUTHORIZED") {
      setExamToken(null);
      setReady(false);
      setError("Die Sitzung ist nicht mehr gültig. Bitte starte die Prüfung erneut.");
    }
  }, [state.error, ready]);

  const session = ready ? (state.data as ExamStateView | undefined) : undefined;
  const running = session?.status === "active";

  // Уход со страницы во время экзамена: подтверждение в шапке, затем пауза.
  useEffect(() => {
    if (!running) return;
    const pauseOnLeave = async () => {
      await interrupt.mutateAsync(undefined);
      setExamToken(null);
      setReady(false);
      setInterrupted(true);
    };
    setExamLeaveGuard(pauseOnLeave);

    // Закрытие вкладки или обновление: паузу отправляем keepalive-запросом.
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const onPageHide = () => {
      const token = getExamToken();
      if (!token) return;
      void fetch(`${window.location.origin}/api/rpc/exam/interrupt`, {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json", "x-exam-token": token },
        body: JSON.stringify({ json: undefined }),
      });
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      setExamLeaveGuard(null);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("pagehide", onPageHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  return (
    <div className="mx-auto max-w-[960px]">
      <h1 className="text-[27px] leading-tight">Prüfungssimulation</h1>

      {startOwn.isPending || (ready && state.isLoading) ? (
        <div className="mt-6">
          <Loader label="Prüfung wird geladen…" />
        </div>
      ) : null}

      {error ? (
        <p className="mt-5 rounded-control bg-[#fbeeec] px-3 py-2 text-[13px] text-destructive">{error}</p>
      ) : null}

      {interrupted ? (
        <p className="mt-5 rounded-control bg-muted px-3 py-2 text-[13px] text-muted-foreground">
          Die Prüfung ist unterbrochen. Der Zeitstand bleibt erhalten, du kannst jederzeit weitermachen.
        </p>
      ) : null}

      {!ready && !startOwn.isPending && (error || interrupted) ? (
        <div className="mt-6">
          <Button onClick={start}>
            <KeyRound className="size-4" strokeWidth={1.6} />
            {interrupted ? "Prüfung fortsetzen" : "Erneut versuchen"}
          </Button>
        </div>
      ) : null}

      {session && session.status === "active" ? (
        <div className="mt-6">
          <ExamRunner
            state={session}
            stateUpdatedAt={state.dataUpdatedAt}
            onInterrupted={() => {
              setExamToken(null);
              setReady(false);
              setInterrupted(true);
            }}
          />
        </div>
      ) : null}

      {session && session.status === "finished" ? (
        <div className="mt-6">
          <ExamResult
            state={session}
            onLeave={() => {
              setExamToken(null);
              setReady(false);
              navigate("/");
            }}
            leaveLabel="Zur Startseite"
            note="Eine neue Simulation ist nur nach dem Zurücksetzen durch den Dozenten möglich."
          />
        </div>
      ) : null}
    </div>
  );
}
