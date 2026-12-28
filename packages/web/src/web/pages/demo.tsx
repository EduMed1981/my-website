import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, Stethoscope } from "lucide-react";
import { Button, Loader } from "../components/ui/primitives";
import { TrailerPlayer } from "../components/trailer";
import { useDemoCourses, useDemoExamCheck, useDemoExamQuestion, useDemoExamStart, useDemoTrailer } from "../queries/demo";

const TRAILER_NOTE = "Demo-Ausschnitt: 2 Minuten aus der Mitte der Lektion. Das volle Video gibt es mit Zugangscode.";
const EXAM_COUNT = 10;

type Tab = "kurse" | "pruefung";

export default function DemoPage() {
  const [tab, setTab] = useState<Tab>("kurse");

  return (
    <div className="min-h-screen bg-[linear-gradient(120deg,#fbfefd_0%,#eef8f3_55%,#dcf2e8_100%)] px-6 py-10">
      <div className="mx-auto w-full max-w-[960px]">
        <header className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Stethoscope className="size-5 text-primary" strokeWidth={1.6} />
            <span className="font-serif text-xl font-semibold tracking-tight">EduMed</span>
            <span className="ml-2 rounded-control bg-white/70 px-2 py-0.5 text-[12px] text-muted-foreground">Demo</span>
          </div>
          <Link href="/" className="text-sm text-primary underline-offset-4 hover:underline">
            Zur Anmeldung
          </Link>
        </header>

        <h1 className="text-[27px] leading-tight">Demo-Tour</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Schau dir die Kurse mit Ausschnitten an oder teste dich mit 10 zufälligen Fragen. Nichts wird gespeichert.
        </p>

        <div className="mt-6 flex gap-2">
          <TabButton active={tab === "kurse"} onClick={() => setTab("kurse")}>
            Kurse
          </TabButton>
          <TabButton active={tab === "pruefung"} onClick={() => setTab("pruefung")}>
            Demo-Prüfung ({EXAM_COUNT} Fragen)
          </TabButton>
        </div>

        <div className="mt-6">{tab === "kurse" ? <CourseTour /> : <DemoExam />}</div>
      </div>
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-control px-4 py-2 text-sm transition-colors ${
        active ? "bg-primary text-primary-foreground" : "bg-white/70 text-muted-foreground hover:bg-white"
      }`}
    >
      {children}
    </button>
  );
}

function CourseTour() {
  const courses = useDemoCourses();
  const [lessonId, setLessonId] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const trailer = useDemoTrailer(lessonId);

  if (courses.isLoading) return <Loader label="Kurse werden geladen…" />;
  if (courses.error) return <p className="text-sm text-destructive">Die Kurse konnten nicht geladen werden.</p>;
  if (!courses.data?.length) return <p className="text-sm text-muted-foreground">Noch keine Kurse veröffentlicht.</p>;

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1.1fr]">
      <div className="space-y-3">
        {courses.data.map((course) => {
          const isOpen = open === course.id;
          return (
            <section key={course.id} className="card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : course.id)}
                className="flex w-full items-start justify-between gap-3 p-4 text-left"
              >
                <div>
                  <h2 className="text-[17px] leading-snug">{course.title}</h2>
                  {course.subject ? <p className="mt-0.5 text-[12px] text-muted-foreground">{course.subject}</p> : null}
                </div>
                <ChevronDown
                  className={`mt-1 size-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`}
                  strokeWidth={1.6}
                />
              </button>
              {isOpen ? (
                <div className="border-t border-border px-4 pb-4 pt-3">
                  {course.description ? (
                    <p className="mb-3 text-[13px] text-muted-foreground">{course.description}</p>
                  ) : null}
                  {course.modules.map((mod) => (
                    <div key={mod.id} className="mt-3">
                      <p className="mb-1 text-[12px] font-medium uppercase tracking-wide text-muted-foreground">
                        {mod.title}
                      </p>
                      <ul className="space-y-1">
                        {mod.lessons.map((lesson) => (
                          <li key={lesson.id}>
                            <button
                              type="button"
                              disabled={!lesson.hasVideo}
                              onClick={() => setLessonId(lesson.id)}
                              className={`w-full rounded-control px-3 py-2 text-left text-[14px] transition-colors disabled:cursor-default disabled:opacity-60 ${
                                lessonId === lesson.id ? "bg-primary/10 text-primary" : "hover:bg-white/80"
                              }`}
                            >
                              {lesson.title}
                              <span className="ml-2 text-[12px] text-muted-foreground">
                                {lesson.durationMin ? `${lesson.durationMin} Min.` : ""}
                                {!lesson.hasVideo ? " · ohne Video" : ""}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      <div className="md:sticky md:top-8 md:self-start">
        <div className="card p-4">
          {lessonId == null ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              Wähle eine Lektion, um den Ausschnitt anzusehen.
            </p>
          ) : trailer.isLoading ? (
            <Loader label="Ausschnitt wird geladen…" />
          ) : trailer.error || !trailer.data ? (
            <p className="py-16 text-center text-sm text-destructive">Der Ausschnitt ist nicht verfügbar.</p>
          ) : trailer.data.youtubeId ? (
            <>
              <TrailerPlayer key={trailer.data.youtubeId} youtubeId={trailer.data.youtubeId} />
              <p className="mt-3 text-[13px] text-muted-foreground">{TRAILER_NOTE}</p>
            </>
          ) : (
            <p className="py-16 text-center text-sm text-muted-foreground">Für diese Lektion ist kein Video hinterlegt.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Одна демо на браузер: флаг ставится при старте, сервер его не хранит. */
const DEMO_USED_KEY = "edumed-demo-exam-started";

type ExamPhase =
  | { kind: "intro" }
  | { kind: "running"; token: string; total: number; index: number; results: boolean[] }
  | { kind: "done"; results: boolean[] };

function DemoExam() {
  const start = useDemoExamStart();
  const [used, setUsed] = useState(() => localStorage.getItem(DEMO_USED_KEY) === "1");
  const [phase, setPhase] = useState<ExamPhase>({ kind: "intro" });

  const begin = () => {
    start.mutate(undefined, {
      onSuccess: (data) => {
        localStorage.setItem(DEMO_USED_KEY, "1");
        setUsed(true);
        setPhase({ kind: "running", token: data.token, total: data.total, index: 0, results: [] });
      },
    });
  };

  if (phase.kind === "intro") {
    return (
      <div className="card max-w-[560px] p-6">
        <h2 className="text-[19px]">Demo-Prüfung</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {EXAM_COUNT} zufällige Fragen aus der Fragenbank. Nach jeder Antwort werden Lösung und Erläuterung angezeigt.
          Das Ergebnis wird nirgends gespeichert. Die Demo kann in diesem Browser einmal absolviert werden.
        </p>
        {start.error ? (
          <p className="mt-4 rounded-control bg-[#fbeeec] px-3 py-2 text-[13px] text-destructive">
            {(start.error as { message?: string }).message ?? "Die Demo konnte nicht gestartet werden."}
          </p>
        ) : null}
        {used ? (
          <p className="mt-5 text-sm text-muted-foreground">
            Die Demo wurde in diesem Browser bereits gestartet. Für den vollen Zugang nutze den Code deines Dozenten.
          </p>
        ) : (
          <Button className="mt-5" loading={start.isPending} onClick={begin}>
            Demo starten
          </Button>
        )}
      </div>
    );
  }

  if (phase.kind === "done") {
    const correct = phase.results.filter(Boolean).length;
    const total = phase.results.length;
    const percent = total ? Math.round((correct / total) * 100) : 0;
    return (
      <div className="card max-w-[560px] p-6">
        <h2 className="text-[19px]">Ergebnis</h2>
        <p className="mt-3 text-[32px] font-semibold text-primary">
          {correct} von {total} richtig
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{percent} %</p>
      </div>
    );
  }

  return (
    <DemoQuestion
      key={phase.index}
      token={phase.token}
      index={phase.index}
      total={phase.total}
      isLast={phase.index === phase.total - 1}
      onNext={(isCorrect) => {
        const results = [...phase.results, isCorrect];
        if (phase.index >= phase.total - 1) {
          setPhase({ kind: "done", results });
        } else {
          setPhase({ ...phase, index: phase.index + 1, results });
        }
      }}
    />
  );
}

function DemoQuestion({
  token,
  index,
  total,
  isLast,
  onNext,
}: {
  token: string;
  index: number;
  total: number;
  isLast: boolean;
  onNext: (isCorrect: boolean) => void;
}) {
  const question = useDemoExamQuestion(token, index);
  const check = useDemoExamCheck();
  const [chosen, setChosen] = useState<string[]>([]);
  const result = check.data;

  if (question.isLoading) return <Loader label="Frage wird geladen…" />;
  if (question.error || !question.data) {
    return <p className="text-sm text-destructive">Frage konnte nicht geladen werden.</p>;
  }

  const q = question.data;
  const toggle = (letter: string) => {
    if (result) return;
    setChosen((prev) => (prev.includes(letter) ? prev.filter((l) => l !== letter) : [...prev, letter]));
  };

  return (
    <div className="card max-w-[720px] p-6">
      <p className="mb-3 text-[12px] text-muted-foreground">
        Frage {index + 1} von {total}
        {q.multiple ? " · Mehrere Antworten möglich" : ""}
      </p>
      <p className="whitespace-pre-line text-[15px] leading-relaxed">{q.stem}</p>
      {q.images.length ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {q.images.map((src, i) => (
            <img key={i} src={src} alt="" className="max-h-64 rounded-control border border-border" />
          ))}
        </div>
      ) : null}

      <ul className="mt-5 space-y-2">
        {q.options.map((option) => {
          const selected = chosen.includes(option.letter);
          const correctLetter = result?.correct.includes(option.letter);
          let tone = "border-border bg-white hover:bg-white/80";
          if (result && correctLetter) tone = "border-[#5fc3a0] bg-[#e6f6ef]";
          else if (result && selected) tone = "border-destructive bg-[#fbeeec]";
          else if (selected) tone = "border-primary bg-primary/5";
          return (
            <li key={option.letter}>
              <button
                type="button"
                onClick={() => toggle(option.letter)}
                disabled={Boolean(result)}
                className={`flex w-full items-start gap-3 rounded-control border px-4 py-3 text-left text-[14px] transition-colors disabled:cursor-default ${tone}`}
              >
                <span className="font-semibold">{option.letter}</span>
                <span>{option.text}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {result ? (
        <div className="mt-5 rounded-control bg-white/70 p-4">
          <p className={`text-sm font-medium ${result.isCorrect ? "text-[#2f8f6b]" : "text-destructive"}`}>
            {result.isCorrect ? "Richtig" : "Falsch"}
          </p>
          {result.explanation ? (
            <p className="mt-2 whitespace-pre-line text-[13px] text-muted-foreground">{result.explanation}</p>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 flex gap-3">
        {!result ? (
          <Button
            disabled={chosen.length === 0}
            loading={check.isPending}
            onClick={() => check.mutate({ token, index, chosen })}
          >
            Antworten
          </Button>
        ) : (
          <Button onClick={() => onNext(result.isCorrect)}>{isLast ? "Ergebnis anzeigen" : "Weiter"}</Button>
        )}
      </div>
    </div>
  );
}
