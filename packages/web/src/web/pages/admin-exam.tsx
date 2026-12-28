import { useEffect, useRef, useState } from "react";
import { Check, Copy, ImagePlus, KeyRound, Trash2 } from "lucide-react";
import { Badge, Button, Input, Loader } from "../components/ui/primitives";
import { ExamImport, fileToJpegDataUrl } from "../components/exam-import";
import { formatDuration } from "../components/exam-runner";
import {
  useExamQuestionImages,
  useCreateExamBatch,
  useDeleteExamBatch,
  useAddExamQuestionImage,
  useDeleteExamQuestion,
  useDeleteExamQuestions,
  useDeleteExamQuestionImage,
  useExamAdminOverview,
  useExamAdminQuestions,
} from "../queries/exam-admin";

type Section = "import" | "bank" | "codes";

export function ExamAdminTab() {
  const [section, setSection] = useState<Section>("import");
  const sections: { id: Section; label: string }[] = [
    { id: "import", label: "Fragen importieren" },
    { id: "bank", label: "Fragenbank" },
    { id: "codes", label: "Prüfungscodes" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {sections.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={
              section === item.id
                ? "rounded-control border border-primary bg-primary-soft px-3 py-1.5 text-[13px] text-primary"
                : "rounded-control border border-border bg-surface px-3 py-1.5 text-[13px] text-muted-foreground hover:text-foreground"
            }
          >
            {item.label}
          </button>
        ))}
      </div>

      {section === "import" ? <ExamImport /> : null}
      {section === "bank" ? <QuestionBank /> : null}
      {section === "codes" ? <ExamCodes /> : null}
    </div>
  );
}

function QuestionThumbs({ id }: { id: number }) {
  const images = useExamQuestionImages(id, true);
  const removeImage = useDeleteExamQuestionImage();
  if (images.isLoading) return <p className="mt-2 text-[12px] text-muted-foreground">Bilder werden geladen…</p>;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {(images.data ?? []).map((src, i) => (
        <div key={i} className="relative">
          <img src={src} alt={`Bild ${i + 1}`} className="max-h-32 rounded-control border border-border bg-white" />
          <button
            type="button"
            aria-label="Bild entfernen"
            disabled={removeImage.isPending}
            onClick={() => {
              if (window.confirm("Dieses Bild aus der Frage entfernen?")) {
                removeImage.mutate({ questionId: id, index: i });
              }
            }}
            className="absolute right-1 top-1 rounded-control bg-surface/90 p-1 text-muted-foreground hover:text-destructive disabled:opacity-50"
          >
            <Trash2 className="size-3.5" strokeWidth={1.6} />
          </button>
        </div>
      ))}
    </div>
  );
}

function QuestionBank() {
  const questions = useExamAdminQuestions(true);
  const remove = useDeleteExamQuestion();
  const removeMany = useDeleteExamQuestions();
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const addImage = useAddExamQuestionImage();
  const imageInput = useRef<HTMLInputElement>(null);
  const imageTarget = useRef<{ id: number; count: number } | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const all = questions.data ?? [];
  const list = all.filter((q) =>
    filter.trim() ? q.stem.toLowerCase().includes(filter.trim().toLowerCase()) : true,
  );
  const visibleIds = list.map((q) => q.id);
  const selectedVisible = visibleIds.filter((id) => selected.has(id)).length;
  const allVisibleSelected = visibleIds.length > 0 && selectedVisible === visibleIds.length;

  // Nach Neuladen oder Löschen die Auswahl auf existierende Fragen beschränken.
  useEffect(() => {
    if (!questions.data) return;
    const known = new Set(questions.data.map((q) => q.id));
    setSelected((prev) => {
      const next = new Set([...prev].filter((id) => known.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [questions.data]);

  function toggleOne(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Wählt alle sichtbaren Fragen (nach Filter) aus oder hebt deren Auswahl auf. */
  function toggleAllVisible() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  }

  async function deleteSelected() {
    const ids = [...selected];
    if (ids.length === 0) return;
    if (!window.confirm(`${ids.length} Fragen aus der Bank löschen? Das lässt sich nicht rückgängig machen.`)) return;
    try {
      await removeMany.mutateAsync({ ids });
      setSelected(new Set());
    } catch {
      /* Fehler zeigt die Anzeige unten */
    }
  }

  async function handleImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    const target = imageTarget.current;
    imageTarget.current = null;
    if (!file || !target) return;
    setImageError(null);
    try {
      const image = await fileToJpegDataUrl(file);
      await addImage.mutateAsync({ questionId: target.id, image });
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Das Bild konnte nicht hinzugefügt werden.");
    }
  }

  return (
    <div className="space-y-4">
      <input
        ref={imageInput}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Bilddatei für Frage auswählen"
        onChange={handleImage}
      />
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-[14px]">
          {questions.data ? `${questions.data.length} Fragen in der Bank` : "Fragenbank"}
        </p>
        <Input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Fragetext durchsuchen"
          className="max-w-[320px]"
        />
      </div>
      {imageError ? <p className="text-[13px] text-destructive">{imageError}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={toggleAllVisible} disabled={visibleIds.length === 0}>
          {allVisibleSelected ? "Auswahl aufheben" : `Alle auswählen (${visibleIds.length})`}
        </Button>
        {selected.size > 0 ? (
          <>
            <span className="text-[13px] text-muted-foreground">{selected.size} ausgewählt</span>
            <Button variant="danger" size="sm" loading={removeMany.isPending} onClick={deleteSelected}>
              <Trash2 className="size-4" strokeWidth={1.6} />
              Ausgewählte löschen
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Abbrechen
            </Button>
          </>
        ) : null}
        {removeMany.error ? (
          <p className="text-[13px] text-destructive">
            {(removeMany.error as { message?: string }).message ?? "Löschen fehlgeschlagen."}
          </p>
        ) : null}
      </div>
      {questions.isLoading ? <Loader /> : null}

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-[12px] uppercase tracking-wide text-muted-foreground">
              <th className="w-10 px-4 py-2.5 font-medium">
                <input
                  type="checkbox"
                  aria-label="Alle sichtbaren Fragen auswählen"
                  className="size-4 cursor-pointer accent-[var(--primary,#0e4741)]"
                  checked={allVisibleSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = selectedVisible > 0 && !allVisibleSelected;
                  }}
                  onChange={toggleAllVisible}
                />
              </th>
              <th className="w-14 px-4 py-2.5 font-medium">Nr.</th>
              <th className="px-4 py-2.5 font-medium">Frage</th>
              <th className="w-28 px-4 py-2.5 font-medium">Richtig</th>
              <th className="w-28 px-4 py-2.5 font-medium text-right"><span className="sr-only">Aktionen</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {list.map((q) => (
              <tr key={q.id} className={selected.has(q.id) ? "bg-primary/5" : undefined}>
                <td className="px-4 py-2.5">
                  <input
                    type="checkbox"
                    aria-label={`Frage ${all.indexOf(q) + 1} auswählen`}
                    className="size-4 cursor-pointer accent-[var(--primary,#0e4741)]"
                    checked={selected.has(q.id)}
                    onChange={() => toggleOne(q.id)}
                  />
                </td>
                <td className="px-4 py-2.5 tabular-nums text-muted-foreground">{all.indexOf(q) + 1}</td>
                <td className="px-4 py-2.5">
                  <p className="line-clamp-2">{q.stem}</p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">{q.options.length} Antworten</p>
                  {q.imageCount > 0 ? <QuestionThumbs id={q.id} /> : null}
                </td>
                <td className="px-4 py-2.5 font-mono">{q.correct.join(", ")}</td>
                <td className="px-4 py-2.5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      aria-label="Bild hinzufügen"
                      title={q.imageCount >= 6 ? "Maximal 6 Bilder" : "Bild hinzufügen"}
                      disabled={q.imageCount >= 6 || addImage.isPending}
                      onClick={() => {
                        imageTarget.current = { id: q.id, count: q.imageCount };
                        imageInput.current?.click();
                      }}
                      className="rounded-control p-1.5 text-muted-foreground hover:text-primary disabled:opacity-40"
                    >
                      <ImagePlus className="size-4" strokeWidth={1.6} />
                    </button>
                    <button
                      type="button"
                      aria-label="Frage löschen"
                      onClick={() => {
                        if (window.confirm("Diese Frage aus der Bank löschen?")) remove.mutate({ id: q.id });
                      }}
                      className="rounded-control p-1.5 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" strokeWidth={1.6} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!questions.isLoading && list.length === 0 ? (
          <p className="px-4 py-6 text-center text-[14px] text-muted-foreground">Keine Fragen gefunden.</p>
        ) : null}
      </div>
    </div>
  );
}

function ExamCodes() {
  const overview = useExamAdminOverview(true);
  const createBatch = useCreateExamBatch();
  const [count, setCount] = useState("10");
  const [label, setLabel] = useState("");
  const error = createBatch.error as { message?: string } | null;

  return (
    <div className="space-y-7">
      <form
        className="card max-w-[560px] space-y-3 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          createBatch.mutate(
            { count: Number(count) || 1, label: label || undefined },
            { onSuccess: () => setLabel("") },
          );
        }}
      >
        <h2 className="text-[17px]">Neue Charge Prüfungscodes</h2>
        <p className="text-[12px] text-muted-foreground">
          Jeder Code ist für einen Teilnehmer, ein Gerät und eine Simulation gedacht. Codes laufen nicht ab.
        </p>
        <div className="flex flex-wrap gap-3">
          <Input
            value={count}
            onChange={(event) => setCount(event.target.value.replace(/\D/g, ""))}
            placeholder="Anzahl (1–300)"
            inputMode="numeric"
            className="max-w-[160px]"
          />
          <Input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Bezeichnung, z. B. Gruppe A"
            className="max-w-[320px]"
          />
        </div>
        {error ? <p className="text-[13px] text-destructive">{error.message}</p> : null}
        <Button type="submit" loading={createBatch.isPending}>
          <KeyRound className="size-4" strokeWidth={1.6} />
          Codes erzeugen
        </Button>
      </form>

      {overview.isLoading ? <Loader /> : null}
      {overview.data && overview.data.batches.length === 0 ? (
        <p className="text-[14px] text-muted-foreground">Noch keine Chargen.</p>
      ) : null}

      {overview.data?.batches
        .slice()
        .reverse()
        .map((batch) => (
          <BatchCard key={batch.id} batch={batch} />
        ))}
    </div>
  );
}

type Batch = {
  id: number;
  label: string;
  createdAt: Date | string | number;
  total: number;
  unused: number;
  active: number;
  finished: number;
  codes: Array<{
    id: number;
    code: string;
    status: "unused" | "active" | "finished";
    participantName: string;
    deviceLabel: string;
    elapsedMs: number;
    running: boolean;
    result: { correct: number; total: number; percent: number } | null;
  }>;
};

const STATUS_LABEL = { unused: "Frei", active: "Läuft", finished: "Beendet" } as const;

function BatchCard({ batch }: { batch: Batch }) {
  const remove = useDeleteExamBatch();
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    } catch {
      /* Zwischenablage nicht verfügbar */
    }
  };

  const created = new Date(batch.createdAt as string | number | Date);
  const freeCodes = batch.codes.filter((c) => c.status === "unused").map((c) => c.code);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-[17px]">
          {batch.label || `Charge ${batch.id}`}
        </h2>
        <span className="text-[13px] text-muted-foreground">
          {Number.isNaN(created.getTime()) ? "" : created.toLocaleDateString("de-DE")} · {batch.total} Codes ·{" "}
          {batch.unused} frei · {batch.active} laufen · {batch.finished} beendet
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => copy(`batch-${batch.id}`, freeCodes.join("\n"))} disabled={freeCodes.length === 0}>
            {copied === `batch-${batch.id}` ? <Check className="size-4" strokeWidth={1.6} /> : <Copy className="size-4" strokeWidth={1.6} />}
            Freie Codes kopieren
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={remove.isPending}
            onClick={() => {
              if (window.confirm("Charge mit allen Codes und Ergebnissen löschen?")) remove.mutate({ id: batch.id });
            }}
          >
            <Trash2 className="size-4" strokeWidth={1.6} />
            Charge löschen
          </Button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted text-left text-[12px] uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-2.5 font-medium">Code</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Teilnehmer</th>
              <th className="px-4 py-2.5 font-medium">Gerät</th>
              <th className="px-4 py-2.5 font-medium">Verbraucht</th>
              <th className="px-4 py-2.5 font-medium">Ergebnis</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {batch.codes.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-2 font-mono tracking-[0.04em]">
                    {c.code}
                    <button
                      type="button"
                      aria-label="Code kopieren"
                      onClick={() => copy(c.code, c.code)}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      {copied === c.code ? <Check className="size-3.5" strokeWidth={1.8} /> : <Copy className="size-3.5" strokeWidth={1.6} />}
                    </button>
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  <Badge tone={c.status === "finished" ? "success" : c.status === "active" ? "primary" : "muted"}>
                    {STATUS_LABEL[c.status]}
                  </Badge>
                </td>
                <td className="px-4 py-2.5">{c.participantName || "—"}</td>
                <td className="px-4 py-2.5 text-muted-foreground">{c.deviceLabel || "—"}</td>
                <td className="px-4 py-2.5 font-mono tabular-nums">
                  {c.status === "unused" ? "—" : formatDuration(c.elapsedMs)}
                </td>
                <td className="px-4 py-2.5 tabular-nums">
                  {c.result ? `${c.result.percent} % (${c.result.correct}/${c.result.total})` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
