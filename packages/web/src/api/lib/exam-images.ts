import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
// Der Worker wird fest eingebunden. Im gebündelten Server gibt es keine
// pdf.worker.mjs-Datei daneben, pdf.js nutzt dann globalThis.pdfjsWorker.
import * as pdfjsWorker from "pdfjs-dist/legacy/build/pdf.worker.mjs";
import jpegJs from "jpeg-js";

(globalThis as any).pdfjsWorker = pdfjsWorker;

/**
 * Bilder aus dem Fragen-PDF. Jedes Bild gehört zur letzten Fragenüberschrift,
 * die im Leseablauf über ihm steht (Seite, dann Höhe). Kleine Grafiken (Logos,
 * Icons) werden übersprungen.
 */

const MIN_SIDE_PT = 40;
export const MAX_IMAGES_PER_QUESTION = 6;
const JPEG_QUALITY = 80;

const OP_TRANSFORM = pdfjs.OPS.transform;
const OP_SAVE = pdfjs.OPS.save;
const OP_RESTORE = pdfjs.OPS.restore;
const OP_PAINT_IMAGE = pdfjs.OPS.paintImageXObject;
const OP_PAINT_INLINE = pdfjs.OPS.paintInlineImageXObject;

type Matrix = [number, number, number, number, number, number];

/** PDF-Matrizenmultiplikation: neu = M × CTM. */
function multiply(m: number[], c: Matrix): Matrix {
  const [a1, b1, c1, d1, e1, f1] = m;
  const [a2, b2, c2, d2, e2, f2] = c;
  return [
    a1 * a2 + b1 * c2,
    a1 * b2 + b1 * d2,
    c1 * a2 + d1 * c2,
    c1 * b2 + d1 * d2,
    e1 * a2 + f1 * c2 + e2,
    e1 * b2 + f1 * d2 + f2,
  ];
}

function loadObject(page: any, name: string): Promise<any> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 10_000);
    page.objs.get(name, (value: any) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

/** Rohe Pixel aus pdf.js in JPEG wandeln. Unbekannte Formate werden übersprungen. */
async function toJpegDataUrl(img: any): Promise<string | null> {
  const { width, height, data } = img ?? {};
  if (!width || !height || !data) return null;
  const channels = data.length === width * height * 3 ? 3 : data.length === width * height * 4 ? 4 : data.length === width * height ? 1 : 0;
  if (!channels) return null;
  // Reines JS (jpeg-js): sharp bricht im gebündelten Bun-Server mit libvips-Fehler ab.
  const src = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++) {
    if (channels === 1) {
      rgba[j++] = src[i];
      rgba[j++] = src[i];
      rgba[j++] = src[i];
    } else {
      rgba[j++] = src[i * channels];
      rgba[j++] = src[i * channels + 1];
      rgba[j++] = src[i * channels + 2];
    }
    rgba[j++] = 255;
  }
  const encoded = jpegJs.encode({ data: rgba, width, height }, JPEG_QUALITY);
  return `data:image/jpeg;base64,${Buffer.from(encoded.data).toString("base64")}`;
}

interface Heading {
  page: number;
  y: number;
  number: number;
}

interface Placed {
  page: number;
  top: number;
  dataUrl: string;
}

/**
 * Liefert je Fragennummer die Bilder in Leseordnung.
 * `numbers` sind die Nummern der erkannten Fragen in PDF-Reihenfolge.
 */
export async function extractQuestionImages(
  buffer: Buffer,
  numbers: number[],
): Promise<Map<number, string[]>> {
  const result = new Map<number, string[]>();
  if (numbers.length === 0) return result;

  const doc = await pdfjs
    .getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, useSystemFonts: true })
    .promise;

  const headings: Heading[] = [];
  const placed: Placed[] = [];
  let next = 0;

  for (let pageNo = 1; pageNo <= doc.numPages; pageNo += 1) {
    const page = await doc.getPage(pageNo);

    // Überschriften: Zeilen «N. …» in der erwarteten Reihenfolge.
    const text = await page.getTextContent();
    const items = (text.items as any[])
      .filter((it) => typeof it.str === "string" && it.str.length > 0)
      .map((it) => ({ str: it.str as string, x: it.transform[4] as number, y: it.transform[5] as number }))
      .sort((a, b) => b.y - a.y || a.x - b.x);
    for (const item of items) {
      if (next >= numbers.length) break;
      const n = numbers[next];
      // «1.» kann als eigenes Textelement ohne folgenden Leerraum stehen.
      if (new RegExp(`^${n}\\.(\\s|$)`).test(item.str.trimStart())) {
        headings.push({ page: pageNo, y: item.y, number: n });
        next += 1;
      }
    }

    // Bildplatzierungen über die CTM-Matrix.
    const ops = await page.getOperatorList();
    let ctm: Matrix = [1, 0, 0, 1, 0, 0];
    const stack: Matrix[] = [];
    for (let i = 0; i < ops.fnArray.length; i += 1) {
      const fn = ops.fnArray[i];
      const args = ops.argsArray[i] as any[];
      if (fn === OP_SAVE) {
        stack.push(ctm);
      } else if (fn === OP_RESTORE) {
        ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
      } else if (fn === OP_TRANSFORM) {
        ctm = multiply(args as number[], ctm);
      } else if (fn === OP_PAINT_IMAGE || fn === OP_PAINT_INLINE) {
        const [a, , , d, , f] = ctm;
        const width = Math.abs(a);
        const height = Math.abs(d);
        if (width < MIN_SIDE_PT || height < MIN_SIDE_PT) continue;
        const top = Math.max(f, f + d);
        // Inline-Bilder tragen die Daten direkt, benannte liegen in page.objs.
        const img =
          fn === OP_PAINT_INLINE ? args[0] : await loadObject(page, String(args[0]));
        const dataUrl = await toJpegDataUrl(img);
        if (dataUrl) placed.push({ page: pageNo, top, dataUrl });
      }
    }
    page.cleanup();
  }

  for (const image of placed) {
    // Letzte Überschrift, die über dem Bild steht.
    let owner: Heading | null = null;
    for (const h of headings) {
      if (h.page < image.page || (h.page === image.page && h.y > image.top)) owner = h;
    }
    if (!owner) continue;
    const list = result.get(owner.number) ?? [];
    if (list.length < MAX_IMAGES_PER_QUESTION) list.push(image.dataUrl);
    result.set(owner.number, list);
  }

  await doc.cleanup();
  return result;
}
