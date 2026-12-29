import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { KeyRound, LogOut, Stethoscope } from "lucide-react";
import { Button, Input, Loader } from "../components/ui/primitives";
import { ExamRunner, type ExamStateView } from "../components/exam-runner";
import { getDeviceId, getDeviceLabel, getExamToken, orpc, setExamToken } from "../lib/api";
import { useExamLogin, useExamState } from "../queries/exam";

const INTERRUPT_NOTICE =
  "Die Prüfung ist unterbrochen. Mit demselben Code auf diesem Gerät kannst du jederzeit weitermachen.";

export default function ExamPage() {
  const queryClient = useQueryClient();
  const [active, setActive] = useState(() => Boolean(getExamToken()));
  const [notice, setNotice] = useState<string | null>(null);
  const state = useExamState(active);

  // Ungültiges oder abgelaufenes Token: zurück zur Anmeldung.
  useEffect(() => {
    const code = (state.error as { code?: string } | null)?.code;
    if (code === "UNAUTHORIZED") {
      setExamToken(null);
      setActive(false);
      setNotice("Die Sitzung ist nicht mehr gültig. Bitte melde dich erneut an.");
    }
  }, [state.error]);

  const leave = (message: string | null) => {
    setExamToken(null);
    setActive(false);
    setNotice(message);
  };

  const session = active ? (state.data as ExamStateView | undefined) : undefined;

  return (
    <div className="min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-[960px] items-center gap-3 px-6 py-4">
          <Stethoscope className="size-5 text-primary" strokeWidth={1.6} />
          <span className="font-serif text-xl font-semibold tracking-tight">EduMed · Prüfung</span>
          {session?.participantName ? (
            <span className="ml-3 text-[14px] text-muted-foreground">Hallo, {session.participantName}</span>
          ) : null}
          <div className="ml-auto flex items-center gap-3">
            <Link href="/" className="text-[13px] text-muted-foreground hover:text-foreground">
              Zur Startseite
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[960px] px-6 py-8">
        {!active ? (
          <ExamLogin
            notice={notice}
            onLoggedIn={(data) => {
              setExamToken(data.token);
              queryClient.setQueryData(orpc.exam.state.queryKey(), data.state);
              setNotice(null);
              setActive(true);
            }}
          />
        ) : null}

        {active && state.isLoading ? <Loader label="Prüfung wird geladen…" /> : null}

        {active && state.error && (state.error as { code?: string }).code !== "UNAUTHORIZED" ? (
          <div className="space-y-3">
            <p className="text-[14px] text-destructive">
              {(state.error as { message?: string }).message ?? "Die Prüfung konnte nicht geladen werden."}
            </p>
            <Button variant="secondary" onClick={() => state.refetch()}>
              Erneut versuchen
            </Button>
          </div>
        ) : null}

        {session && session.status === "active" ? (
          <ExamRunner
            state={session}
            stateUpdatedAt={state.dataUpdatedAt}
            onInterrupted={() => leave(INTERRUPT_NOTICE)}
          />
        ) : null}

        {session && session.status === "finished" ? (
          <ExamResult state={session} onLeave={() => leave(null)} />
        ) : null}
      </main>
    </div>
  );
}

function ExamLogin({
  notice,
  onLoggedIn,
}: {
  notice: string | null;
  onLoggedIn: (data: { token: string; state: ExamStateView }) => void;
}) {
  const login = useExamLogin();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const error = login.error as { message?: string } | null;

  return (
    <div className="mx-auto max-w-[440px] rise">
      <h1 className="text-[27px] leading-tight">Prüfungssimulation</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Melde dich mit deinem Prüfungscode an. Der Code gilt für eine Simulation auf diesem Gerät.
      </p>

      {notice ? (
        <p className="mt-5 rounded-control bg-[#fbeeec] px-3 py-2 text-[13px] text-destructive">{notice}</p>
      ) : null}

      <form
        className="card mt-7 space-y-4 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          login.mutate(
            {
              code,
              name: name || undefined,
              deviceId: getDeviceId(),
              deviceLabel: getDeviceLabel(),
            },
            {
              onSuccess: (data) => onLoggedIn(data as { token: string; state: ExamStateView }),
            },
          );
        }}
      >
        <div>
          <label htmlFor="exam-code" className="mb-1.5 block text-[13px] text-muted-foreground">
            Prüfungscode
          </label>
          <Input
            id="exam-code"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder="EXM-XXXX-XXXX"
            autoComplete="off"
            spellCheck={false}
            required
            className="font-mono tracking-[0.06em] uppercase"
          />
        </div>

        <div>
          <label htmlFor="exam-name" className="mb-1.5 block text-[13px] text-muted-foreground">
            Name (optional, nur für die Begrüßung)
          </label>
          <Input
            id="exam-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Anna Schmidt"
            autoComplete="name"
          />
        </div>

        {error ? (
          <p className="rounded-control bg-[#fbeeec] px-3 py-2 text-[13px] text-destructive">
            {error.message ?? "Anmeldung fehlgeschlagen"}
          </p>
        ) : null}

        <Button type="submit" loading={login.isPending} className="w-full">
          {!login.isPending ? <KeyRound className="size-4" strokeWidth={1.6} /> : null}
          Prüfung starten oder fortsetzen
        </Button>
      </form>
    </div>
  );
}

export function ExamResult({
  state,
  onLeave,
  leaveLabel = "Zur Anmeldung",
  note,
}: {
  state: ExamStateView;
  onLeave: () => void;
  leaveLabel?: string;
  note?: string;
}) {
  const result = state.result;
  return (
    <div className="mx-auto max-w-[440px] rise">
      <h1 className="text-[27px] leading-tight">Prüfung beendet</h1>
      <div className="card mt-7 p-6">
        {result ? (
          <>
            <p className="text-[13px] uppercase tracking-wide text-muted-foreground">Ergebnis</p>
            <p className="mt-1 font-serif text-[44px] leading-none tabular-nums">{result.percent} %</p>
            <p className="mt-3 text-[15px] text-muted-foreground">
              {result.correct} von {result.total} Fragen richtig
            </p>
          </>
        ) : (
          <p className="text-[14px]">Das Ergebnis ist nicht verfügbar.</p>
        )}
      </div>
      {note ? <p className="mt-4 text-[13px] text-muted-foreground">{note}</p> : null}
      <Button variant="secondary" className="mt-6" onClick={onLeave}>
        <LogOut className="size-4" strokeWidth={1.6} />
        {leaveLabel}
      </Button>
    </div>
  );
}
