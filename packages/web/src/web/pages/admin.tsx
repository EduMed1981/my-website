import { useState } from "react";
import {
  Ban,
  BookPlus,
  Check,
  ClipboardCheck,
  Copy,
  Eye,
  FolderPlus,
  KeyRound,
  Link2Off,
  Plus,
  RotateCcw,
  Monitor,
  Smartphone,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import {
  Badge,
  Button,
  Input,
  Loader,
  Textarea,
} from "../components/ui/primitives";
import {
  useAdminCodes,
  useAdminStudents,
  useAdminTree,
  useAdminViews,
  useUnbindStudent,
  useReleaseDevice,
  useCreateCode,
  useCreateCourse,
  useCreateLesson,
  useCreateModule,
  useResetStudentExam,
  useDeleteCode,
  useDeleteCourse,
  useDeleteLesson,
  useDeleteModule,
  useSetCodeRevoked,
} from "../queries/admin";
import { cn } from "../lib/utils";
import { ExamAdminTab } from "./admin-exam";

type Tab = "content" | "codes" | "students" | "views" | "exam";

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("content");

  const tabs: { id: Tab; label: string; icon: typeof Video }[] = [
    { id: "content", label: "Kurse und Lektionen", icon: Video },
    { id: "codes", label: "Zugangscodes", icon: KeyRound },
    { id: "students", label: "Teilnehmer", icon: Users },
    { id: "views", label: "Aufrufprotokoll", icon: Eye },
    { id: "exam", label: "Prüfung", icon: ClipboardCheck },
  ];

  return (
    <div className="rise">
      <h1 className="text-[30px] leading-tight">Verwaltung</h1>
      <p className="mt-2 text-muted-foreground">
        Kurse, Module und Lektionen, Einladungscodes, Prüfungssimulation und Fortschritt der
        Teilnehmer.
      </p>

      <div className="mt-6 flex gap-1 border-b border-border">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors",
              tab === item.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <item.icon className="size-4" strokeWidth={1.6} />
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-7">
        {tab === "content" ? <ContentTab /> : null}
        {tab === "codes" ? <CodesTab /> : null}
        {tab === "students" ? <StudentsTab /> : null}
        {tab === "views" ? <ViewsTab /> : null}
        {tab === "exam" ? <ExamAdminTab /> : null}
      </div>
    </div>
  );
}

function ContentTab() {
  const tree = useAdminTree(true);
  const createCourse = useCreateCourse();
  const deleteCourse = useDeleteCourse();
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");

  return (
    <div className="space-y-8">
      <form
        className="card max-w-[560px] space-y-3 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          createCourse.mutate(
            {
              title,
              subject: subject || undefined,
              description: description || undefined,
            },
            {
              onSuccess: () => {
                setTitle("");
                setSubject("");
                setDescription("");
              },
            },
          );
        }}
      >
        <h2 className="text-[17px]">Neuer Kurs</h2>
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Kurstitel"
          required
        />
        <Input
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          placeholder="Fach (zum Beispiel Histologie)"
        />
        <Textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Beschreibung"
          rows={2}
        />
        <Button type="submit" loading={createCourse.isPending}>
          <BookPlus className="size-4" strokeWidth={1.6} />
          Kurs hinzufügen
        </Button>
      </form>

      {tree.isLoading ? <Loader /> : null}

      <div className="space-y-6">
        {tree.data?.map((course) => (
          <section key={course.id} className="card p-5">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-[19px] leading-snug">{course.title}</h2>
                  {course.subject ? (
                    <Badge tone="primary">{course.subject}</Badge>
                  ) : null}
                </div>
                {course.description ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {course.description}
                  </p>
                ) : null}
              </div>
              <Button
                variant="danger"
                size="sm"
                loading={
                  deleteCourse.isPending &&
                  deleteCourse.variables?.id === course.id
                }
                onClick={() => {
                  if (
                    confirm(
                      `Kurs „${course.title}“ mit allen Lektionen löschen?`,
                    )
                  ) {
                    deleteCourse.mutate({ id: course.id });
                  }
                }}
              >
                <Trash2 className="size-4" strokeWidth={1.6} />
                Kurs löschen
              </Button>
            </div>

            <div className="mt-5 space-y-5">
              {course.modules.map((mod) => (
                <ModuleBlock key={mod.id} mod={mod} />
              ))}
            </div>

            <NewModuleForm courseId={course.id} />
          </section>
        ))}
      </div>
    </div>
  );
}

type ModuleData = {
  id: number;
  title: string;
  lessons: {
    id: number;
    title: string;
    description: string | null;
    youtubeId: string;
  }[];
};

function ModuleBlock({ mod }: { mod: ModuleData }) {
  const deleteModule = useDeleteModule();
  const deleteLesson = useDeleteLesson();

  return (
    <div className="rounded-card border border-border">
      <div className="flex items-center gap-3 border-b border-border bg-muted px-4 py-2.5">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">
          {mod.title}
        </p>
        <button
          type="button"
          onClick={() => {
            if (confirm(`Modul „${mod.title}“ mit allen Lektionen löschen?`)) {
              deleteModule.mutate({ id: mod.id });
            }
          }}
          className="text-muted-foreground transition-colors hover:text-destructive"
          aria-label="Modul löschen"
        >
          <Trash2 className="size-4" strokeWidth={1.6} />
        </button>
      </div>

      <ul className="divide-y divide-border">
        {mod.lessons.length === 0 ? (
          <li className="px-4 py-3 text-[13px] text-muted-foreground">
            Noch keine Lektionen
          </li>
        ) : null}
        {mod.lessons.map((lesson) => (
          <li key={lesson.id} className="flex items-start gap-3 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-sm">{lesson.title}</span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                {lesson.youtubeId
                  ? `YouTube: ${lesson.youtubeId}`
                  : "Kein Video hinterlegt"}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Lektion „${lesson.title}“ löschen?`)) {
                  deleteLesson.mutate({ id: lesson.id });
                }
              }}
              className="text-muted-foreground transition-colors hover:text-destructive"
              aria-label="Lektion löschen"
            >
              <Trash2 className="size-4" strokeWidth={1.6} />
            </button>
          </li>
        ))}
      </ul>

      <NewLessonForm moduleId={mod.id} />
    </div>
  );
}

function NewLessonForm({ moduleId }: { moduleId: number }) {
  const createLesson = useCreateLesson();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [youtube, setYoutube] = useState("");
  const [description, setDescription] = useState("");

  const error = createLesson.error as { message?: string } | null;

  if (!open) {
    return (
      <div className="border-t border-border px-4 py-3">
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
          <Plus className="size-4" strokeWidth={1.6} />
          Lektion hinzufügen
        </Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-3 border-t border-border px-4 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        createLesson.mutate(
          {
            moduleId,
            title,
            youtube: youtube || undefined,
            description: description || undefined,
          },
          {
            onSuccess: () => {
              setTitle("");
              setYoutube("");
              setDescription("");
              setOpen(false);
            },
          },
        );
      }}
    >
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Titel der Lektion"
        required
      />
      <Input
        value={youtube}
        onChange={(event) => setYoutube(event.target.value)}
        placeholder="YouTube-Link oder Video-ID"
      />
      <Textarea
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder="Beschreibung der Lektion"
        rows={2}
      />
      {error ? (
        <p className="text-[13px] text-destructive">{error.message}</p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={createLesson.isPending}>
          Lektion speichern
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setOpen(false)}
        >
          Abbrechen
        </Button>
      </div>
    </form>
  );
}

function NewModuleForm({ courseId }: { courseId: number }) {
  const createModule = useCreateModule();
  const [title, setTitle] = useState("");

  return (
    <form
      className="mt-5 flex flex-wrap gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        createModule.mutate(
          { courseId, title },
          { onSuccess: () => setTitle("") },
        );
      }}
    >
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Titel des neuen Moduls"
        required
        className="max-w-[320px]"
      />
      <Button
        type="submit"
        variant="secondary"
        loading={createModule.isPending}
      >
        <FolderPlus className="size-4" strokeWidth={1.6} />
        Modul hinzufügen
      </Button>
    </form>
  );
}

function CodesTab() {
  const codes = useAdminCodes(true);
  const createCode = useCreateCode();
  const setRevoked = useSetCodeRevoked();
  const deleteCode = useDeleteCode();
  const [label, setLabel] = useState("");
  const [role, setRole] = useState<"student" | "admin">("student");
  const [maxUses, setMaxUses] = useState("1");
  const [copied, setCopied] = useState<string | null>(null);

  const error = createCode.error as { message?: string } | null;

  return (
    <div className="space-y-7">
      <form
        className="card max-w-[560px] space-y-3 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          createCode.mutate(
            { label: label || undefined, role, maxUses: Number(maxUses) || 1 },
            { onSuccess: () => setLabel("") },
          );
        }}
      >
        <h2 className="text-[17px]">Neuer Zugangscode</h2>
        <Input
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Vergeben an: Vor- und Nachname des Teilnehmers"
        />
        <p className="text-[12px] text-muted-foreground">
          Bei einem Code mit einer einzigen Anmeldung muss der Teilnehmer sich
          genau mit diesem Namen anmelden. Bleibt das Feld leer oder sind
          mehrere Anmeldungen erlaubt, ist jeder Name möglich.
        </p>
        <div className="flex flex-wrap gap-3">
          <select
            value={role}
            onChange={(event) =>
              setRole(event.target.value as "student" | "admin")
            }
            className="field max-w-[200px]"
          >
            <option value="student">Teilnehmer</option>
            <option value="admin">Administrator</option>
          </select>
          <Input
            value={maxUses}
            onChange={(event) =>
              setMaxUses(event.target.value.replace(/\D/g, ""))
            }
            placeholder="Anzahl der Anmeldungen"
            inputMode="numeric"
            className="max-w-[160px]"
          />
        </div>
        {error ? (
          <p className="text-[13px] text-destructive">{error.message}</p>
        ) : null}
        <Button type="submit" loading={createCode.isPending}>
          <KeyRound className="size-4" strokeWidth={1.6} />
          Code erzeugen
        </Button>
      </form>

      {codes.isLoading ? <Loader /> : null}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-[12px] uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-2.5 font-medium">Code</th>
              <th className="px-4 py-2.5 font-medium">Vergeben an</th>
              <th className="px-4 py-2.5 font-medium">Rolle</th>
              <th className="px-4 py-2.5 font-medium">Anmeldungen</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium text-right">Aktionen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {codes.data?.map((code) => (
              <tr key={code.id}>
                <td className="px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(code.code);
                      setCopied(code.code);
                      window.setTimeout(() => setCopied(null), 1500);
                    }}
                    className="flex items-center gap-1.5 font-mono text-[13px] transition-colors hover:text-primary"
                  >
                    {code.code}
                    {copied === code.code ? (
                      <Check
                        className="size-3.5 text-success"
                        strokeWidth={2}
                      />
                    ) : (
                      <Copy
                        className="size-3.5 text-muted-foreground"
                        strokeWidth={1.6}
                      />
                    )}
                  </button>
                </td>
                <td className="px-4 py-2.5 text-muted-foreground">
                  {code.label ?? "—"}
                </td>
                <td className="px-4 py-2.5">
                  {code.role === "admin" ? (
                    <Badge tone="primary">Admin</Badge>
                  ) : (
                    "Teilnehmer"
                  )}
                </td>
                <td className="px-4 py-2.5 tabular-nums text-muted-foreground">
                  {code.uses} / {code.maxUses}
                </td>
                <td className="px-4 py-2.5">
                  {code.revoked ? (
                    <Badge>widerrufen</Badge>
                  ) : code.uses >= code.maxUses ? (
                    <Badge>aufgebraucht</Badge>
                  ) : (
                    <Badge tone="success">aktiv</Badge>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setRevoked.mutate({
                          id: code.id,
                          revoked: !code.revoked,
                        })
                      }
                      className="text-muted-foreground transition-colors hover:text-foreground"
                      aria-label={
                        code.revoked ? "Code reaktivieren" : "Code widerrufen"
                      }
                    >
                      {code.revoked ? (
                        <RotateCcw className="size-4" strokeWidth={1.6} />
                      ) : (
                        <Ban className="size-4" strokeWidth={1.6} />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Code ${code.code} löschen?`))
                          deleteCode.mutate({ id: code.id });
                      }}
                      className="text-muted-foreground transition-colors hover:text-destructive"
                      aria-label="Code löschen"
                    >
                      <Trash2 className="size-4" strokeWidth={1.6} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StudentsTab() {
  const students = useAdminStudents(true);
  const unbind = useUnbindStudent();
  const resetExam = useResetStudentExam();
  const releaseDevice = useReleaseDevice();
  const formatter = new Intl.DateTimeFormat("de-DE", {
    dateStyle: "short",
    timeStyle: "short",
  });

  if (students.isLoading) return <Loader />;

  return (
    <div className="card overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted text-left text-[12px] uppercase tracking-wide text-muted-foreground">
            <th className="px-4 py-2.5 font-medium">Name</th>
            <th className="px-4 py-2.5 font-medium">Code</th>
            <th className="px-4 py-2.5 font-medium">Gerät</th>
            <th className="px-4 py-2.5 font-medium">
              Abgeschlossene Lektionen
            </th>
            <th className="px-4 py-2.5 font-medium">Letzte Anmeldung</th>
            <th className="px-4 py-2.5 font-medium">Aktionen</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {students.data?.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-4 text-muted-foreground">
                Bisher hat sich niemand angemeldet.
              </td>
            </tr>
          ) : null}
          {students.data?.map((student) => (
            <tr key={student.id}>
              <td className="px-4 py-2.5">
                {student.name}
                {student.role === "admin" ? (
                  <span className="ml-2">
                    <Badge tone="primary">Admin</Badge>
                  </span>
                ) : null}
              </td>
              <td className="px-4 py-2.5 font-mono text-[13px] text-muted-foreground">
                {student.code ?? "—"}
              </td>
              <td className="px-4 py-2.5 text-[13px] text-muted-foreground">
                Browser: {student.webDevice ?? "—"}
                <br />
                App: {student.mobileDevice ?? "—"}
              </td>
              <td className="px-4 py-2.5 tabular-nums">{student.completed}</td>
              <td className="px-4 py-2.5 text-muted-foreground">
                {formatter.format(new Date(student.lastSeenAt))}
              </td>
              <td className="px-4 py-2.5 whitespace-nowrap">
                {student.webDevice ? (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Browser-Bindung von „${student.name}“ aufheben? Der Fortschritt bleibt erhalten, die Anmeldung ist danach von einem neuen Browser möglich.`,
                        )
                      ) {
                        releaseDevice.mutate({
                          id: student.id,
                          platform: "web",
                        });
                      }
                    }}
                  >
                    <Monitor className="size-4" strokeWidth={1.6} />
                    Browser freigeben
                  </Button>
                ) : null}
                {student.mobileDevice ? (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (
                        window.confirm(
                          `App-Bindung von „${student.name}“ aufheben? Der Fortschritt bleibt erhalten, die Anmeldung ist danach von einem neuen Mobilgerät möglich.`,
                        )
                      ) {
                        releaseDevice.mutate({
                          id: student.id,
                          platform: "mobile",
                        });
                      }
                    }}
                  >
                    <Smartphone className="size-4" strokeWidth={1.6} />
                    App freigeben
                  </Button>
                ) : null}
                {student.role === "student" ? (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Prüfungssimulation von „${student.name}“ zurücksetzen? Antworten und Ergebnis werden gelöscht, die Prüfung beginnt danach neu.`,
                        )
                      ) {
                        resetExam.mutate({ id: student.id });
                      }
                    }}
                  >
                    <RotateCcw className="size-4" strokeWidth={1.6} />
                    Prüfung zurücksetzen
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (
                      window.confirm(
                        `Code von „${student.name}“ trennen? Der Teilnehmereintrag, sein Fortschritt und das Protokoll werden gelöscht, der Code wird für eine andere Person frei.`,
                      )
                    ) {
                      unbind.mutate({ id: student.id });
                    }
                  }}
                >
                  <Link2Off className="size-4" strokeWidth={1.6} />
                  Trennen
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ViewsTab() {
  const views = useAdminViews(true);
  const formatter = new Intl.DateTimeFormat("de-DE", {
    dateStyle: "short",
    timeStyle: "short",
  });

  if (views.isLoading) return <Loader />;

  return (
    <div className="card overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted text-left text-[12px] uppercase tracking-wide text-muted-foreground">
            <th className="px-4 py-2.5 font-medium">Zeitpunkt</th>
            <th className="px-4 py-2.5 font-medium">Teilnehmer</th>
            <th className="px-4 py-2.5 font-medium">Code</th>
            <th className="px-4 py-2.5 font-medium">Lektion</th>
            <th className="px-4 py-2.5 font-medium">Kurs</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {views.data?.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-4 text-muted-foreground">
                Bisher wurde keine Lektion geöffnet.
              </td>
            </tr>
          ) : null}
          {views.data?.map((view) => (
            <tr key={view.id}>
              <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">
                {formatter.format(new Date(view.viewedAt))}
              </td>
              <td className="px-4 py-2.5">{view.studentName}</td>
              <td className="px-4 py-2.5 font-mono text-[13px] text-muted-foreground">
                {view.code ?? "—"}
              </td>
              <td className="px-4 py-2.5">{view.lessonTitle}</td>
              <td className="px-4 py-2.5 text-muted-foreground">
                {view.courseTitle}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
