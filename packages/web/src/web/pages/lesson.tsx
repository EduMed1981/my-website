import { Link, useParams } from "wouter";
import { Check, ChevronLeft, ChevronRight, Circle, Clock } from "lucide-react";
import { Player } from "../components/player";
import { Button, Loader } from "../components/ui/primitives";
import { useLesson, useSetProgress } from "../queries/catalog";
import { cn } from "../lib/utils";

export default function LessonPage() {
  const { id } = useParams<{ id: string }>();
  const lessonId = Number(id);
  const query = useLesson(lessonId);
  const setProgress = useSetProgress();

  if (query.isLoading) return <Loader />;
  if (query.isError || !query.data)
    return <p className="text-sm text-destructive">Lektion nicht gefunden.</p>;

  const { lesson, outline, completed, prev, next } = query.data;
  const grouped: { moduleId: number; moduleTitle: string; items: typeof outline }[] = [];
  for (const item of outline) {
    let group = grouped.find((g) => g.moduleId === item.moduleId);
    if (!group) {
      group = { moduleId: item.moduleId, moduleTitle: item.moduleTitle, items: [] };
      grouped.push(group);
    }
    group.items.push(item);
  }

  const toggle = () => setProgress.mutate({ lessonId: lesson.id, completed: !completed });

  return (
    <div className="rise">
      <Link
        to={`/courses/${lesson.courseId}`}
        className="mb-6 inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="size-4" strokeWidth={1.6} />
        {lesson.courseTitle}
      </Link>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div>
          <Player
            youtubeId={lesson.youtubeId}
            onEnded={() => {
              if (!completed) setProgress.mutate({ lessonId: lesson.id, completed: true });
            }}
          />

          <div className="mt-5">
            <p className="text-[12px] font-medium uppercase tracking-wide text-primary">
              {lesson.moduleTitle}
            </p>
            <h1 className="mt-1 text-[26px] leading-tight">{lesson.title}</h1>
            {lesson.durationMin > 0 ? (
              <p className="mt-2 flex items-center gap-1.5 text-[13px] text-muted-foreground">
                <Clock className="size-4" strokeWidth={1.6} />
                {lesson.durationMin} Min.
              </p>
            ) : null}
            {lesson.description ? (
              <p className="mt-4 max-w-[68ch] text-muted-foreground">{lesson.description}</p>
            ) : null}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              variant={completed ? "secondary" : "primary"}
              loading={setProgress.isPending}
              onClick={toggle}
            >
              {!setProgress.isPending ? (
                completed ? (
                  <Check className="size-4 text-success" strokeWidth={2} />
                ) : (
                  <Circle className="size-4" strokeWidth={1.6} />
                )
              ) : null}
              {completed ? "Lektion abgeschlossen" : "Als abgeschlossen markieren"}
            </Button>

            <div className="ml-auto flex gap-2">
              {prev ? (
                <Link to={`/lessons/${prev.id}`}>
                  <Button variant="secondary" size="sm">
                    <ChevronLeft className="size-4" strokeWidth={1.6} />
                    Zurück
                  </Button>
                </Link>
              ) : null}
              {next ? (
                <Link to={`/lessons/${next.id}`}>
                  <Button variant="secondary" size="sm">
                    Nächste Lektion
                    <ChevronRight className="size-4" strokeWidth={1.6} />
                  </Button>
                </Link>
              ) : null}
            </div>
          </div>
        </div>

        <aside className="card h-fit overflow-hidden">
          <p className="border-b border-border px-4 py-3 text-[13px] font-medium text-muted-foreground">
            Kursinhalt
          </p>
          <div className="max-h-[70vh] overflow-y-auto">
            {grouped.map((group) => (
              <div key={group.moduleId} className="border-b border-border last:border-b-0">
                <p className="bg-muted px-4 py-2 text-[12px] uppercase tracking-wide text-muted-foreground">
                  {group.moduleTitle}
                </p>
                <ul>
                  {group.items.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={`/lessons/${item.id}`}
                        className={cn(
                          "flex items-start gap-2.5 border-l-2 px-4 py-2.5 text-sm transition-colors",
                          item.id === lesson.id
                            ? "border-primary bg-primary-soft text-primary"
                            : "border-transparent text-foreground hover:bg-muted",
                        )}
                      >
                        {item.completed ? (
                          <Check className="mt-0.5 size-3.5 shrink-0 text-success" strokeWidth={2} />
                        ) : (
                          <Circle
                            className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                            strokeWidth={1.5}
                          />
                        )}
                        <span className="min-w-0 flex-1">{item.title}</span>
                        {item.durationMin > 0 ? (
                          <span className="shrink-0 text-[12px] text-muted-foreground">
                            {item.durationMin} Min.
                          </span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
