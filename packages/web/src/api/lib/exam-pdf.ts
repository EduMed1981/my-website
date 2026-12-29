import PDFParser from "pdf2json";
import { extractQuestionImages } from "./exam-images";

/**
 * Разбор PDF с тестовыми вопросами в структуру «вопрос → варианты → правильные → пояснение».
 *
 * Опора на шрифт: правильный вариант напечатан жирным, пояснение — мельче вариантов.
 * pdf2json отдаёт для каждого фрагмента TS = [fontId, size, bold, italic].
 */

export interface ParsedOption {
  letter: string;
  text: string;
}

export interface ParsedQuestion {
  /** Номер вопроса из PDF, для отладки. */
  number: number;
  stem: string;
  options: ParsedOption[];
  correct: string[];
  explanation: string;
  /** JPEG-Bilder als data:-URL, nur wenn das Bild im PDF bei dieser Frage steht. */
  images: string[];
}

export interface ExamPdfResult {
  questions: ParsedQuestion[];
  warnings: string[];
}

interface Fragment {
  text: string;
  x: number;
  size: number;
  bold: boolean;
}

interface Line {
  page: number;
  y: number;
  fragments: Fragment[];
}

const Y_TOLERANCE = 0.05;
// Пробел после номера необязателен: «1.» и текст вопроса могут стоять в разных фрагментах без пробела.
const QUESTION_RE = /^(\d{1,3})\.\s*(.*)$/;
const OPTION_RE = /^([A-H])\)\s*(.*)$/;

function decode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parsePdfTexts(buffer: Buffer): Promise<Array<{ pages: any[] }>> {
  return new Promise((resolve, reject) => {
    const parser = new (PDFParser as any)(null, 1);
    parser.on("pdfParser_dataError", (err: any) => reject(err?.parserError ?? err));
    parser.on("pdfParser_dataReady", (data: any) => resolve([{ pages: data.Pages ?? [] }]));
    parser.parseBuffer(buffer);
  });
}

/** Собирает строки документа по всем страницам в порядке чтения. */
function buildLines(pages: any[]): Line[] {
  const lines: Line[] = [];
  pages.forEach((page, pageIndex) => {
    const texts = [...(page.Texts ?? [])].sort(
      (a: any, b: any) => a.y - b.y || a.x - b.x,
    );
    let current: Line | null = null;
    for (const t of texts) {
      const fragments: Fragment[] = (t.R ?? []).map((r: any) => ({
        text: decode(r.T ?? ""),
        x: t.x,
        size: Number(r.TS?.[1] ?? 0),
        bold: Number(r.TS?.[2] ?? 0) === 1,
      }));
      if (!fragments.length) continue;
      if (!current || Math.abs(current.y - t.y) > Y_TOLERANCE) {
        current = { page: pageIndex, y: t.y, fragments: [] };
        lines.push(current);
      }
      current.fragments.push(...fragments);
    }
  });
  return lines;
}

function lineText(line: Line) {
  return line.fragments
    .map((f) => f.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function mode(values: number[]) {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = 0;
  let bestCount = -1;
  for (const [v, c] of counts) {
    if (c > bestCount) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

export async function parseExamPdf(buffer: Buffer): Promise<ExamPdfResult> {
  const [{ pages }] = await parsePdfTexts(buffer);
  const lines = buildLines(pages);
  const warnings: string[] = [];

  // Размер шрифта вариантов — самый частый у букв «A)», «B)» …
  const letterSizes: number[] = [];
  for (const line of lines) {
    const first = line.fragments[0];
    if (first && /^[A-H]\)$/.test(first.text.trim())) letterSizes.push(first.size);
  }
  const optionSize = letterSizes.length ? mode(letterSizes) : 0;
  if (!optionSize) warnings.push("Varianten (A), B) …) wurden nicht gefunden.");

  const questions: ParsedQuestion[] = [];
  let expected = 1;
  let draft: {
    number: number;
    stemParts: string[];
    options: Array<{ letter: string; parts: string[]; bold: boolean }>;
    explanationParts: string[];
    inExplanation: boolean;
  } | null = null;

  const flush = () => {
    if (!draft) return;
    const stem = draft.stemParts.join(" ").replace(/\s+/g, " ").trim();
    const options = draft.options.map((o) => ({
      letter: o.letter,
      text: o.parts.join(" ").replace(/\s+/g, " ").trim(),
    }));
    const correct = draft.options.filter((o) => o.bold).map((o) => o.letter);
    const explanation = draft.explanationParts.join(" ").replace(/\s+/g, " ").trim();
    const label = `Frage ${draft.number}`;
    if (!stem) warnings.push(`${label}: Fragetext fehlt.`);
    if (options.length < 2) warnings.push(`${label}: weniger als zwei Varianten.`);
    if (correct.length === 0) warnings.push(`${label}: keine fett gesetzte richtige Antwort.`);
    questions.push({ number: draft.number, stem, options, correct, explanation, images: [] });
    draft = null;
  };

  for (const line of lines) {
    const text = lineText(line);
    if (!text) continue;
    // Служебные строки вида «3 / 12» (номера страниц) пропускаем.
    if (/^\d+\s*\/\s*\d+$/.test(text)) continue;

    const qMatch = text.match(QUESTION_RE);
    const stemFragment = line.fragments[0];
    if (qMatch && Number(qMatch[1]) === expected && stemFragment && stemFragment.bold) {
      flush();
      expected += 1;
      draft = {
        number: Number(qMatch[1]),
        stemParts: [qMatch[2]],
        options: [],
        explanationParts: [],
        inExplanation: false,
      };
      continue;
    }
    if (!draft) continue;

    const optMatch = text.match(OPTION_RE);
    if (optMatch && !draft.inExplanation) {
      // Буква «A)» — отдельный фрагмент, жирность смотрим только у текста варианта.
      const bold = line.fragments
        .slice(1)
        .some((f) => f.bold && f.text.trim().length > 0);
      draft.options.push({ letter: optMatch[1], parts: [optMatch[2]], bold });
      continue;
    }

    const fragment = line.fragments[0];
    const size = fragment?.size ?? 0;
    const isExplanation = !!optionSize && size < optionSize - 0.3;

    if (draft.options.length === 0) {
      // До вариантов всё, что не вопрос, — продолжение текста вопроса.
      draft.stemParts.push(text);
      continue;
    }

    if (!draft.inExplanation && !isExplanation) {
      // Перенос длинного варианта на следующую строку.
      const last = draft.options[draft.options.length - 1];
      last.parts.push(text);
      if (fragment?.bold) last.bold = true;
      continue;
    }

    draft.inExplanation = true;
    draft.explanationParts.push(text);
  }
  flush();

  if (questions.length === 0) warnings.push("Keine Fragen erkannt. Prüfe, ob die PDF-Datei Text enthält.");

  if (questions.length > 0) {
    try {
      const images = await extractQuestionImages(
        buffer,
        questions.map((q) => q.number),
      );
      for (const q of questions) q.images = images.get(q.number) ?? [];
    } catch (err) {
      console.error("exam images failed:", err);
      warnings.push("Bilder konnten nicht aus der PDF gelesen werden. Fragen wurden ohne Bilder erkannt.");
    }
  }
  return { questions, warnings };
}
