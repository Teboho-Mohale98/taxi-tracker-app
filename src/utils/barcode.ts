import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

// Only imported when the scanner opens, because the reader is close to 1 MB.
// It is served with the app, and pictures are read on the phone and never uploaded.
const ready = prepareZXingModule({
  overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) },
  fireImmediately: true,
});

/** Returns the text of every PDF417 barcode (the kind on a licence disc) in the picture. */
export async function readPdf417(image: ImageData): Promise<string[]> {
  await ready;
  const found = await readBarcodes(image, { formats: ['PDF417'], tryHarder: true, textMode: 'Plain' });
  return found.filter(b => b.isValid).map(b => b.text);
}
