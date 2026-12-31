// A photo of the sign at the stop: reads the stop number from it and checks it, together with the position.
// The photo is read on the phone itself. It is never sent and never kept.
import { distanceText, towards } from "./walk.js";

// Numbers in the text that can be a stop number, whole ones only.
export const numbersIn = (text) => [...new Set((text.match(/(?<!\d)\d{3,5}(?!\d)/g) ?? []).filter((n) => n[0] !== "0"))];

const NEAR = 60, FAR = 200;
// stop: where to board; around: other stops near it; fix: a fresh position or null.
export function checkSign({ numbers, stop, around = [], fix }) {
  const metres = fix ? towards(fix, stop).metres : null, slack = fix?.accuracy ?? 0;
  if (stop.code && numbers.includes(stop.code)) {
    if (metres === null) return { ok: true, text: `המספר נכון: תחנה ${stop.code}. אין כרגע מיקום, אז בדקנו רק לפי השלט.` };
    if (metres <= NEAR + slack) return { ok: true, sure: true, text: `אתה בתחנה הנכונה. גם המספר ${stop.code} וגם המיקום מתאימים.` };
    if (metres > FAR + slack) return { ok: false, text: `המספר ${stop.code} נכון, אבל המיקום שלך רחוק ${distanceText(metres)} מהתחנה. כדאי לבדוק את המיקום.` };
    return { ok: true, text: `המספר נכון: תחנה ${stop.code}. לפי המיקום אתה במרחק ${distanceText(metres)} ממנה.` };
  }
  const other = around.find((s) => numbers.includes(s.code));
  if (other) return { ok: false, text: `זו לא התחנה שלך. צילמת את תחנה ${other.code}, והתחנה שלך היא ${stop.code}${metres === null ? "" : `, במרחק ${distanceText(metres)}`}.` };
  const read = numbers.filter((n) => n.length === 5);
  if (read.length === 1) return { ok: false, retry: true, text: `קראנו ${read[0]}, והתחנה שלך היא ${stop.code}. אם זה לא מה שכתוב בשלט, צלם שוב מקרוב.` };
  return { ok: null, retry: true, text: `לא הצלחנו לקרוא את מספר התחנה. צלם מקרוב, כשהמספר ישר וברור. מחפשים ${stop.code}.` };
}

// Gray, at a size the reader likes. The second look stretches the contrast hard, for shade and glare.
function draw(image, long, hard) {
  const scale = long / Math.max(image.width, image.height), canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  const data = pen.getImageData(0, 0, canvas.width, canvas.height), px = data.data, seen = new Uint32Array(256);
  for (let i = 0; i < px.length; i += 4) seen[(px[i] = (px[i] * 3 + px[i + 1] * 6 + px[i + 2]) / 10)]++;
  let low = 0, high = 255;
  for (let n = 0; (n += seen[low]) < px.length / 400 && low < 254; ) low++;
  for (let n = 0; (n += seen[high]) < px.length / 400 && high > low + 1; ) high--;
  for (let i = 0; i < px.length; i += 4) {
    let v = Math.min(255, Math.max(0, ((px[i] - low) * 255) / (high - low)));
    if (hard) v = Math.min(255, Math.max(0, (v - 128) * 2.2 + 128));
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  pen.putImageData(data, 0, 0);
  return canvas;
}

let reader = null; // about 7 MB, fetched only on the first photo and kept by the browser
function loadReader() {
  const at = new URL("./vendor/ocr/", import.meta.url).href;
  return (reader ??= import("./vendor/ocr/tesseract.esm.min.js").then(async ({ default: { createWorker } }) => {
    const worker = await createWorker("eng", 1, { workerPath: `${at}worker.min.js`, corePath: `${at}tesseract-core-simd-lstm.wasm.js`, langPath: at.slice(0, -1), workerBlobURL: false });
    await worker.setParameters({ tessedit_pageseg_mode: "11", tessedit_char_whitelist: "0123456789" });
    return worker;
  }).catch((error) => { reader = null; throw error; }));
}

// Looks up to three times, and stops as soon as a number it knows is found.
export async function readSign(file, known) {
  const [worker, image] = await Promise.all([loadReader(), createImageBitmap(file, { imageOrientation: "from-image" })]);
  const all = new Set();
  for (const [long, hard] of [[1600, false], [1000, true], [2400, false]]) {
    const { data } = await worker.recognize(draw(image, long, hard));
    for (const n of numbersIn(data.text)) all.add(n);
    if (known.some((n) => all.has(n))) break;
  }
  image.close();
  return [...all];
}
