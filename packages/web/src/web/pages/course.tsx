import { Link, useParams } from "wouter";
import { Check, ChevronLeft, Clock, Play, VideoOff } from "lucide-react";
import { useCourse } from "../queries/catalog";
import { Loader, ProgressBar } from "../components/ui/primitives";

export default function CoursePage() {
  const { id } = useParams<{ id: string }>();
  const course = useCourse(Number(id));

  if (course.isLoading) return <Loader />;
  if (course.isError || !course.data)
    return <p className="text-sm text-destructive">Kurs nicht gefunden.</p>;

  const { course: info, modules } = course.data;
  const lessons = modules.flatMap((m) => m.lessons);
  const done = lessons.filter((l) => l.completed).length;
  const percent = lessons.length > 0 ? (done / lessons.length) * 100 : 0;

  return (
    <div className="rise">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="size-4" strokeWidth={1.6} />
        Alle Kurse
      </Link>

      <header className="max-w-[68ch]">
        {info.subject ? (
          <span className="text-[12px] font-medium uppercase tracking-wide text-primary">
            {info.subject}
          </span>
        ) : null}
        <h1 className="mt-1 text-[30px] leading-tight">{info.title}</h1>
        {info.description ? <p className="mt-2 text-muted-foreground">{info.description}</p> : null}

        <div className="mt-5 max-w-[380px]">
          <ProgressBar value={percent} />
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {done} von {lessons.length} Lektionen abgeschlossen
          </p>
        </div>
      </header>

      <div className="mt-9 space-y-8">
        {modules.map((mod) => (
          <section key={mod.id}>
            <h2 className="text-[17px]">{mod.title}</h2>
            <ul className="card mt-3 divide-y divide-border overflow-hidden">
              {mod.lessons.length === 0 ? (
                <li className="px-4 py-3 text-sm text-muted-foreground">Noch keine Lektionen</li>
              ) : null}
              {mod.lessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    to={`/lessons/${lesson.id}`}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted"
                  >
                    <span
                      className={
                        lesson.completed
                          ? "flex size-6 shrink-0 items-center justify-center rounded-full bg-[#e7f2ec] text-success"
                          : "flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
                      }
                    >
                      {lesson.completed ? (
                        <Check className="size-3.5" strokeWidth={2} />
                      ) : lesson.hasVideo ? (
                        <Play className="size-3" strokeWidth={2} />
                      ) : (
                        <VideoOff className="size-3" strokeWidth={2} />
                      )}
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{lesson.title}</span>
                      {lesson.description ? (
                        <span className="block truncate text-[13px] text-muted-foreground">
                          {lesson.description}
                        </span>
                      ) : null}
                    </span>

                    {lesson.durationMin > 0 ? (
                      <span className="flex shrink-0 items-center gap-1 text-[13px] text-muted-foreground">
                        <Clock className="size-3.5" strokeWidth={1.6} />
                        {lesson.durationMin} Min.
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
