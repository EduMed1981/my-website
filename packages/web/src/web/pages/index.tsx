import { Link } from "wouter";
import { ArrowRight, BookOpen, Clock } from "lucide-react";
import { useCourses } from "../queries/catalog";
import { Loader, ProgressBar } from "../components/ui/primitives";

export default function CoursesPage({ userName }: { userName: string }) {
  const courses = useCourses();

  return (
    <div className="rise">
      <header className="max-w-[68ch]">
        <h1 className="text-[30px] leading-tight">Hallo, {userName.split(" ")[0]}</h1>
        <p className="mt-2 text-muted-foreground">
          Kurse aus den medizinischen Fächern. Markiere abgeschlossene Lektionen — dein Fortschritt wird gespeichert.
        </p>
      </header>

      {courses.isLoading ? <Loader /> : null}

      {courses.isError ? (
        <p className="mt-8 text-sm text-destructive">Die Kurse konnten nicht geladen werden.</p>
      ) : null}

      {courses.data?.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground">
          Es wurden noch keine Kurse angelegt. Schau später wieder vorbei.
        </p>
      ) : null}

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {courses.data?.map((course, index) => {
          const percent =
            course.lessonCount > 0 ? (course.completedCount / course.lessonCount) * 100 : 0;
          return (
            <Link
              key={course.id}
              to={`/courses/${course.id}`}
              className="card group block p-5 transition-colors hover:border-primary rise"
              style={{ animationDelay: `${index * 40}ms` }}
            >
              {course.subject ? (
                <span className="text-[12px] font-medium uppercase tracking-wide text-primary">
                  {course.subject}
                </span>
              ) : null}
              <h2 className="mt-1 text-[19px] leading-snug">{course.title}</h2>
              {course.description ? (
                <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                  {course.description}
                </p>
              ) : null}

              <div className="mt-4 flex items-center gap-4 text-[13px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <BookOpen className="size-4" strokeWidth={1.6} />
                  {course.lessonCount} Lektionen
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock className="size-4" strokeWidth={1.6} />
                  {course.totalMinutes} Min.
                </span>
                <span className="ml-auto flex items-center gap-1 text-primary opacity-0 transition-opacity group-hover:opacity-100">
                  Öffnen
                  <ArrowRight className="size-4" strokeWidth={1.6} />
                </span>
              </div>

              <div className="mt-4">
                <ProgressBar value={percent} />
                <p className="mt-1.5 text-[12px] text-muted-foreground">
                  {course.completedCount} von {course.lessonCount} abgeschlossen
                </p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
