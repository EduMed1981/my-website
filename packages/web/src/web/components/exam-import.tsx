import { useRef, useState } from "react";
import { ImagePlus, Plus, Trash2, Upload } from "lucide-react";
import { Button, Input, Textarea } from "./ui/primitives";
import { cn } from "../lib/utils";
import { useImportExamQuestions, useParseExamPdf } from "../queries/exam-admin";

const LETTERS = ["A", "B", "C", "D", "E"];

interface Draft {
  key: number;
  number: number;
  stem: string;
  options: { letter: string; text: string }[];
  correct: string[];
  explanation: string;
  warnings: string[];
  images: string[];
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Bild (jpg/png/…) auf max. 1400 px verkleinern und als JPEG-Data-URL liefern (Limit Server: 2 MB Text). */
export function fileToJpegDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Bild konnte nicht gelesen werden"));
    };
    img.onload = () => {
      const scale = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("Canvas nicht verfügbar"));
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      let dataUrl = "";
      for (const quality of [0.85, 0.7, 0.55]) {
        dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length <= 1_900_000) break;
      }
      if (dataUrl.length > 1_900_000) {
        reject(new Error("Bild ist auch verkleinert zu groß"));
        return;
      }
      resolve(dataUrl);
    };
    img.src = url;
  });
}

/** Ein Block: PDF-Import mit Vorschau und manuelles Hinzufügen einer Frage. */
export function ExamImport() {
  return (
    <div className="space-y-7">
      <PdfImport />
      <ManualQuestion />
    </div>
  );
}

function PdfImport() {
  const parse = useParseExamPdf();
  const importQuestions = useImportExamQuestions();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [fileName, setFileName] = useState("");
  const [keySeq, setKeySeq] = useState(1);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const imageTarget = useRef<number | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const handleImage = async (file: File | undefined) => {
    const key = imageTarget.current;
    if (!file || key === null) return;
    setImageError(null);
    try {
      const dataUrl = await fileToJpegDataUrl(file);
      setDrafts((prev) =>
        prev.map((d) => (d.key === key && d.images.length < 6 ? { ...d, images: [...d.images, dataUrl] } : d)),
      );
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Bild konnte nicht gelesen werden");
    }
  };

  const parseError = parse.error as { message?: string } | null;
  const importError = importQuestions.error as { message?: string } | null;
  const invalid = drafts.some((d) => d.correct.length === 0 || !d.stem.trim());

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setSavedCount(null);
    setReadError(null);
    setFileName(file.name);
    let fileBase64: string;
    try {
      fileBase64 = await readAsBase64(file);
    } catch {
      setReadError("Die Datei konnte nicht gelesen werden. Bitte erneut auswählen.");
      return;
    }
    parse.mutate(
      { fileBase64 },
      {
        onSuccess: (result) => {
          let seq = keySeq;
          const next: Draft[] = result.questions.map((q) => ({
            key: seq++,
            number: q.number,
            stem: q.stem,
            options: q.options,
            correct: q.correct,
            explanation: q.explanation,
            warnings: [],
            images: q.images ?? [],
          }));
          setKeySeq(seq);
          setDrafts(next);
          setWarnings(result.warnings);
        },
      },
    );
  };

  return (
    <section className="card max-w-[860px] space-y-4 p-5">
      <div>
        <h2 className="text-[17px]">Fragen aus PDF importieren</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Im PDF ist die richtige Antwort fett gesetzt, die Erklärung kleiner. Vor dem Speichern
          siehst du die erkannten Fragen und kannst einzelne entfernen.
        </p>
      </div>

      <div>
        <Button
          type="button"
          variant="secondary"
          onClick={() => fileInput.current?.click()}
          disabled={parse.isPending}
        >
          <Upload className="size-4" strokeWidth={1.6} />
          {fileName ? `Datei: ${fileName}` : "PDF auswählen"}
        </Button>
        <input
          ref={fileInput}
          type="file"
          aria-label="PDF-Datei auswählen"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            void handleFile(file);
          }}
        />
      </div>

      {parse.isPending ? <p className="text-[13px] text-muted-foreground">PDF wird gelesen…</p> : null}
      {parseError ? <p className="text-[13px] text-destructive">{parseError.message}</p> : null}
      {readError ? <p className="text-[13px] text-destructive">{readError}</p> : null}

      {warnings.length > 0 ? (
        <div className="rounded-control bg-[#fbf3e4] px-3 py-2 text-[13px]">
          <p className="font-medium">Hinweise zum Import</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {savedCount !== null ? (
        <p className="text-[13px] text-success">{savedCount} Fragen wurden in die Fragenbank übernommen.</p>
      ) : null}

      {drafts.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[14px]">Vorschau: {drafts.length} Fragen</p>
            <Button
              className="ml-auto"
              disabled={invalid || drafts.length === 0}
              loading={importQuestions.isPending}
              onClick={async () => {
                const count = drafts.length;
                const payload = drafts.map((d) => ({
                  stem: d.stem,
                  options: d.options.filter((o) => o.text.trim()),
                  correct: d.correct,
                  explanation: d.explanation,
                  images: d.images,
                }));
                // Порциями, чтобы тело запроса не упиралось в лимит при большом числе картинок.
                const BATCH = 10;
                try {
                  for (let i = 0; i < payload.length; i += BATCH) {
                    await importQuestions.mutateAsync({ questions: payload.slice(i, i + BATCH) });
                  }
                  setDrafts([]);
                  setWarnings([]);
                  setFileName("");
                  setSavedCount(count);
                } catch {
                  // Ошибка показывается через importQuestions.error.
                }
              }}
            >
              Alle übernehmen
            </Button>
          </div>
          {invalid ? (
            <p className="text-[13px] text-destructive">
              Bei manchen Fragen fehlt die richtige Antwort oder der Fragetext. Entferne sie oder prüfe die PDF.
            </p>
          ) : null}
          {importError ? <p className="text-[13px] text-destructive">{importError.message}</p> : null}

          <input
            ref={imageInput}
            type="file"
            aria-label="Bilddatei für Frage auswählen"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handleImage(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {imageError ? <p className="mb-2 text-[13px] text-destructive">{imageError}</p> : null}
          <ol className="space-y-3">
            {drafts.map((draft, index) => (
              <li key={draft.key} className="rounded-control border border-border p-4">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 shrink-0 text-[13px] tabular-nums text-muted-foreground">
                    {index + 1}.
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-pre-line text-[15px] font-semibold leading-snug">{draft.stem}</p>
                    {draft.images.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {draft.images.map((src, i) => (
                          <div key={i} className="relative">
                            <img
                              src={src}
                              alt={`Bild ${i + 1} zu Frage ${index + 1}`}
                              className="max-h-48 rounded-control border border-border bg-white"
                            />
                            <button
                              type="button"
                              aria-label="Bild entfernen"
                              onClick={() =>
                                setDrafts((prev) =>
                                  prev.map((d) =>
                                    d.key === draft.key ? { ...d, images: d.images.filter((_, j) => j !== i) } : d,
                                  ),
                                )
                              }
                              className="absolute right-1 top-1 rounded-control bg-surface/90 p-1 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" strokeWidth={1.6} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <ul className="mt-2 space-y-1 text-[14px]">
                      {draft.options.map((option) => {
                        const isCorrect = draft.correct.includes(option.letter);
                        return (
                          <li key={option.letter} className={cn(isCorrect && "font-semibold text-success")}>
                            {option.letter}) {option.text} {isCorrect ? "✓" : ""}
                          </li>
                        );
                      })}
                    </ul>
                    {draft.correct.length === 0 ? (
                      <p className="mt-2 text-[12px] text-destructive">Keine richtige Antwort erkannt</p>
                    ) : null}
                    {draft.explanation ? (
                      <p className="mt-2 text-[13px] text-muted-foreground">{draft.explanation}</p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    aria-label="Bild hochladen"
                    disabled={draft.images.length >= 6}
                    onClick={() => {
                      imageTarget.current = draft.key;
                      imageInput.current?.click();
                    }}
                    className="shrink-0 rounded-control p-1.5 text-muted-foreground hover:text-foreground disabled:opacity-40"
                  >
                    <ImagePlus className="size-4" strokeWidth={1.6} />
                  </button>
                  <button
                    type="button"
                    aria-label="Frage entfernen"
                    onClick={() => setDrafts((prev) => prev.filter((d) => d.key !== draft.key))}
                    className="shrink-0 rounded-control p-1.5 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-4" strokeWidth={1.6} />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}

function ManualQuestion() {
  const importQuestions = useImportExamQuestions();
  const [stem, setStem] = useState("");
  const [texts, setTexts] = useState<string[]>(LETTERS.map(() => ""));
  const [correct, setCorrect] = useState<string[]>([]);
  const [explanation, setExplanation] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const error = importQuestions.error as { message?: string } | null;

  const reset = () => {
    setStem("");
    setTexts(LETTERS.map(() => ""));
    setCorrect([]);
    setExplanation("");
  };

  return (
    <form
      className="card max-w-[860px] space-y-4 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        setLocalError(null);
        const options = LETTERS.map((letter, i) => ({ letter, text: texts[i].trim() })).filter((o) => o.text);
        const chosen = correct.filter((l) => options.some((o) => o.letter === l));
        if (options.length < 2) return setLocalError("Mindestens zwei Antworten ausfüllen");
        if (chosen.length === 0) return setLocalError("Mindestens eine richtige Antwort ankreuzen");
        importQuestions.mutate(
          { questions: [{ stem, options, correct: chosen, explanation }] },
          { onSuccess: reset },
        );
      }}
    >
      <div>
        <h2 className="text-[17px]">Frage manuell hinzufügen</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Leere Antworten werden weggelassen. Mehrere richtige Antworten sind möglich.
        </p>
      </div>
      <Textarea
        value={stem}
        onChange={(event) => setStem(event.target.value)}
        placeholder="Fragetext"
        rows={3}
        required
      />
      <div className="space-y-2">
        {LETTERS.map((letter, i) => (
          <div key={letter} className="flex items-center gap-3">
            <input
              type="checkbox"
              aria-label={`Antwort ${letter} ist richtig`}
              checked={correct.includes(letter)}
              onChange={(event) =>
                setCorrect((prev) =>
                  event.target.checked ? [...prev, letter] : prev.filter((l) => l !== letter),
                )
              }
              className="size-4 accent-[var(--color-primary)]"
            />
            <span className="w-6 text-[14px] font-medium">{letter})</span>
            <Input
              value={texts[i]}
              onChange={(event) =>
                setTexts((prev) => prev.map((t, j) => (j === i ? event.target.value : t)))
              }
              placeholder={`Antwort ${letter}`}
            />
          </div>
        ))}
      </div>
      <Textarea
        value={explanation}
        onChange={(event) => setExplanation(event.target.value)}
        placeholder="Erklärung (optional)"
        rows={2}
      />
      {localError || error ? (
        <p className="text-[13px] text-destructive">{localError ?? error?.message}</p>
      ) : null}
      <Button type="submit" loading={importQuestions.isPending}>
        <Plus className="size-4" strokeWidth={1.6} />
        Frage speichern
      </Button>
    </form>
  );
}
