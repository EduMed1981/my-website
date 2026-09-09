import { useState } from "react";
import {
  Ban,
  BookPlus,
  Check,
  Copy,
  FolderPlus,
  KeyRound,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { Badge, Button, Input, Loader, Textarea } from "../components/ui/primitives";
import {
  useAdminCodes,
  useAdminStudents,
  useAdminTree,
  useCreateCode,
  useCreateCourse,
  useCreateLesson,
  useCreateModule,
  useDeleteCode,
  useDeleteCourse,
  useDeleteLesson,
  useDeleteModule,
  useSetCodeRevoked,
} from "../queries/admin";
import { cn } from "../lib/utils";

type Tab = "content" | "codes" | "students";

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("content");

  const tabs: { id: Tab; label: string; icon: typeof Video }[] = [
    { id: "content", label: "Курсы и уроки", icon: Video },
    { id: "codes", label: "Коды доступа", icon: KeyRound },
    { id: "students", label: "Студенты", icon: Users },
  ];

  return (
    <div className="rise">
      <h1 className="text-[30px] leading-tight">Админка</h1>
      <p className="mt-2 text-muted-foreground">
        Курсы, модули и уроки, инвайт-коды и прогресс студентов.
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
        <h2 className="text-[17px]">Новый курс</h2>
        <Input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Название курса"
          required
        />
        <Input
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          placeholder="Предмет (например, Гистология)"
        />
        <Textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Описание"
          rows={2}
        />
        <Button type="submit" loading={createCourse.isPending}>
          <BookPlus className="size-4" strokeWidth={1.6} />
          Добавить курс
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
                  {course.subject ? <Badge tone="primary">{course.subject}</Badge> : null}
                </div>
                {course.description ? (
                  <p className="mt-1 text-sm text-muted-foreground">{course.description}</p>
                ) : null}
              </div>
              <Button
                variant="danger"
                size="sm"
                loading={deleteCourse.isPending && deleteCourse.variables?.id === course.id}
                onClick={() => {
                  if (confirm(`Удалить курс «${course.title}» со всеми уроками?`)) {
                    deleteCourse.mutate({ id: course.id });
                  }
                }}
              >
                <Trash2 className="size-4" strokeWidth={1.6} />
                Удалить курс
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
    durationMin: number;
  }[];
};

function ModuleBlock({ mod }: { mod: ModuleData }) {
  const deleteModule = useDeleteModule();
  const deleteLesson = useDeleteLesson();

  return (
    <div className="rounded-card border border-border">
      <div className="flex items-center gap-3 border-b border-border bg-muted px-4 py-2.5">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{mod.title}</p>
        <button
          type="button"
          onClick={() => {
            if (confirm(`Удалить модуль «${mod.title}» с уроками?`)) {
              deleteModule.mutate({ id: mod.id });
            }
          }}
          className="text-muted-foreground transition-colors hover:text-destructive"
          aria-label="Удалить модуль"
        >
          <Trash2 className="size-4" strokeWidth={1.6} />
        </button>
      </div>

      <ul className="divide-y divide-border">
        {mod.lessons.length === 0 ? (
          <li className="px-4 py-3 text-[13px] text-muted-foreground">Уроков пока нет</li>
        ) : null}
        {mod.lessons.map((lesson) => (
          <li key={lesson.id} className="flex items-start gap-3 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-sm">{lesson.title}</span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                {lesson.youtubeId ? `YouTube: ${lesson.youtubeId}` : "видео не задано"}
                {lesson.durationMin ? ` · ${lesson.durationMin} мин` : ""}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                if (confirm(`Удалить урок «${lesson.title}»?`)) {
                  deleteLesson.mutate({ id: lesson.id });
                }
              }}
              className="text-muted-foreground transition-colors hover:text-destructive"
              aria-label="Удалить урок"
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
  const [duration, setDuration] = useState("");

  const error = createLesson.error as { message?: string } | null;

  if (!open) {
    return (
      <div className="border-t border-border px-4 py-3">
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
          <Plus className="size-4" strokeWidth={1.6} />
          Добавить урок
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
            durationMin: duration ? Number(duration) : undefined,
          },
          {
            onSuccess: () => {
              setTitle("");
              setYoutube("");
              setDescription("");
              setDuration("");
              setOpen(false);
            },
          },
        );
      }}
    >
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Название урока"
        required
      />
      <Input
        value={youtube}
        onChange={(event) => setYoutube(event.target.value)}
        placeholder="Ссылка на YouTube или ID видео"
      />
      <Textarea
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder="Описание урока"
        rows={2}
      />
      <Input
        value={duration}
        onChange={(event) => setDuration(event.target.value.replace(/\D/g, ""))}
        placeholder="Длительность, мин"
        inputMode="numeric"
      />
      {error ? <p className="text-[13px] text-destructive">{error.message}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={createLesson.isPending}>
          Сохранить урок
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Отмена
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
        createModule.mutate({ courseId, title }, { onSuccess: () => setTitle("") });
      }}
    >
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Название нового модуля"
        required
        className="max-w-[320px]"
      />
      <Button type="submit" variant="secondary" loading={createModule.isPending}>
        <FolderPlus className="size-4" strokeWidth={1.6} />
        Добавить модуль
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
        <h2 className="text-[17px]">Новый код доступа</h2>
        <Input
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="Кому выдан (например, Поток 2026, группа 4)"
        />
        <div className="flex flex-wrap gap-3">
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as "student" | "admin")}
            className="field max-w-[200px]"
          >
            <option value="student">Студент</option>
            <option value="admin">Администратор</option>
          </select>
          <Input
            value={maxUses}
            onChange={(event) => setMaxUses(event.target.value.replace(/\D/g, ""))}
            placeholder="Число входов"
            inputMode="numeric"
            className="max-w-[160px]"
          />
        </div>
        {error ? <p className="text-[13px] text-destructive">{error.message}</p> : null}
        <Button type="submit" loading={createCode.isPending}>
          <KeyRound className="size-4" strokeWidth={1.6} />
          Сгенерировать код
        </Button>
      </form>

      {codes.isLoading ? <Loader /> : null}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-[12px] uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-2.5 font-medium">Код</th>
              <th className="px-4 py-2.5 font-medium">Кому</th>
              <th className="px-4 py-2.5 font-medium">Роль</th>
              <th className="px-4 py-2.5 font-medium">Входы</th>
              <th className="px-4 py-2.5 font-medium">Статус</th>
              <th className="px-4 py-2.5 font-medium text-right">Действия</th>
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
                      <Check className="size-3.5 text-success" strokeWidth={2} />
                    ) : (
                      <Copy className="size-3.5 text-muted-foreground" strokeWidth={1.6} />
                    )}
                  </button>
                </td>
                <td className="px-4 py-2.5 text-muted-foreground">{code.label ?? "—"}</td>
                <td className="px-4 py-2.5">
                  {code.role === "admin" ? <Badge tone="primary">админ</Badge> : "студент"}
                </td>
                <td className="px-4 py-2.5 tabular-nums text-muted-foreground">
                  {code.uses} / {code.maxUses}
                </td>
                <td className="px-4 py-2.5">
                  {code.revoked ? (
                    <Badge>отозван</Badge>
                  ) : code.uses >= code.maxUses ? (
                    <Badge>исчерпан</Badge>
                  ) : (
                    <Badge tone="success">активен</Badge>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRevoked.mutate({ id: code.id, revoked: !code.revoked })}
                      className="text-muted-foreground transition-colors hover:text-foreground"
                      aria-label={code.revoked ? "Вернуть код" : "Отозвать код"}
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
                        if (confirm(`Удалить код ${code.code}?`)) deleteCode.mutate({ id: code.id });
                      }}
                      className="text-muted-foreground transition-colors hover:text-destructive"
                      aria-label="Удалить код"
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
  const formatter = new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short" });

  if (students.isLoading) return <Loader />;

  return (
    <div className="card overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-muted text-left text-[12px] uppercase tracking-wide text-muted-foreground">
            <th className="px-4 py-2.5 font-medium">Имя</th>
            <th className="px-4 py-2.5 font-medium">Код</th>
            <th className="px-4 py-2.5 font-medium">Пройдено уроков</th>
            <th className="px-4 py-2.5 font-medium">Последний вход</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {students.data?.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-4 py-4 text-muted-foreground">
                Пока никто не входил.
              </td>
            </tr>
          ) : null}
          {students.data?.map((student) => (
            <tr key={student.id}>
              <td className="px-4 py-2.5">
                {student.name}
                {student.role === "admin" ? (
                  <span className="ml-2">
                    <Badge tone="primary">админ</Badge>
                  </span>
                ) : null}
              </td>
              <td className="px-4 py-2.5 font-mono text-[13px] text-muted-foreground">
                {student.code ?? "—"}
              </td>
              <td className="px-4 py-2.5 tabular-nums">{student.completed}</td>
              <td className="px-4 py-2.5 text-muted-foreground">
                {formatter.format(new Date(student.lastSeenAt))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
