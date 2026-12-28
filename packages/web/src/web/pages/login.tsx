import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { KeyRound, Stethoscope } from "lucide-react";
import { Button, Input } from "../components/ui/primitives";
import { getDeviceId, getDeviceLabel, setExamToken } from "../lib/api";
import { useExamLogin } from "../queries/exam";
import { useLogin, takeKickedNotice } from "../queries/auth";

export default function LoginPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[linear-gradient(120deg,#fbfefd_0%,#eef8f3_55%,#dcf2e8_100%)] px-6 py-12">
      {/* Stethoskop links, EKG-Linie rechts — dekorativ */}
      <img
        src="/login/stethoscope.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -left-6 bottom-0 h-[92%] max-h-[860px] select-none opacity-95 max-md:hidden"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 400 120"
        className="pointer-events-none absolute right-0 top-[38%] w-[30%] max-w-[420px] max-md:hidden"
        fill="none"
      >
        <path
          d="M0 62 H120 L140 58 L152 62 L162 22 L176 98 L188 56 L198 62 H232 L244 50 L254 62 H400"
          stroke="#5fc3a0"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          opacity="0.75"
        />
      </svg>

      <div className="relative z-10 w-full max-w-[800px] rise md:ml-[26%] md:mr-auto">
        <div className="mb-8 flex items-center gap-2">
          <Stethoscope className="size-5 text-primary" strokeWidth={1.6} />
          <span className="font-serif text-xl font-semibold tracking-tight">EduMed</span>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <LoginCard
            title="Videolektionen"
            description="Der Zugang zu den Videolektionen erfolgt über einen Einladungscode vom Dozenten."
          >
            <VideoLoginForm />
          </LoginCard>
          <LoginCard
            title="Prüfungssimulation"
            description="Melde dich mit deinem Prüfungscode an. Der Code gilt für eine Simulation auf diesem Gerät."
          >
            <ExamLoginForm />
          </LoginCard>
        </div>

        <div className="mt-8 flex flex-col items-start gap-2 rounded-card border border-border bg-white/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium">Noch ohne Code?</p>
            <p className="text-[13px] text-muted-foreground">
              Schau dir Kurse mit Ausschnitten an oder teste dich mit einer Demo-Prüfung.
            </p>
          </div>
          <Link
            href="/demo"
            className="inline-flex h-10 shrink-0 items-center rounded-control border border-primary px-4 text-sm font-medium text-primary transition-colors hover:bg-primary/5"
          >
            Demo-Tour ansehen
          </Link>
        </div>
      </div>
    </div>
  );
}

function LoginCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="flex flex-col">
      <h1 className="text-[27px] leading-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      {children}
    </section>
  );
}

function VideoLoginForm() {
  const login = useLogin();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [notice] = useState(() => takeKickedNotice());

  const error = login.error as { message?: string } | null;

  return (
    <>
      {notice ? (
        <p className="mt-5 rounded-control bg-[#fbeeec] px-3 py-2 text-[13px] text-destructive">{notice}</p>
      ) : null}

      <form
        className="card mt-7 flex-1 space-y-4 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          login.mutate({
            code,
            name,
            deviceId: getDeviceId(),
            platform: "web" as const,
            deviceLabel: getDeviceLabel(),
          });
        }}
      >
        <div className="block">
          <label htmlFor="access-code" className="mb-1.5 block text-[13px] text-muted-foreground">
            Zugangscode
          </label>
          <Input
            id="access-code"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder="MED-XXXX-XXXX"
            autoComplete="off"
            spellCheck={false}
            required
            className="font-mono tracking-[0.06em] uppercase"
          />
        </div>

        <div className="block">
          <label htmlFor="student-name" className="mb-1.5 block text-[13px] text-muted-foreground">
            Vor- und Nachname
          </label>
          <Input
            id="student-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Anna Schmidt"
            autoComplete="name"
            required
          />
          <p className="mt-1.5 text-[12px] text-muted-foreground">
            Genau so, wie der Name beim Dozenten hinterlegt ist.
          </p>
        </div>

        {error ? (
          <p className="rounded-control bg-[#fbeeec] px-3 py-2 text-[13px] text-destructive">
            {error.message ?? "Anmeldung fehlgeschlagen"}
          </p>
        ) : null}

        <Button type="submit" loading={login.isPending} className="w-full">
          {!login.isPending ? <KeyRound className="size-4" strokeWidth={1.6} /> : null}
          Anmelden
        </Button>
      </form>
    </>
  );
}

function ExamLoginForm() {
  const login = useExamLogin();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const error = login.error as { message?: string } | null;

  return (
    <form
      className="card mt-7 flex-1 space-y-4 p-5"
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
            onSuccess: (data) => {
              setExamToken((data as { token: string }).token);
              window.location.assign("/pruefung");
            },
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
  );
}
