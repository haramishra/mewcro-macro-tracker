import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";

/**
 * Finds a barcode in a picture. Safari can't do this by itself, so every browser uses the same reader.
 * It's about 1 MB. Only load this file with import(), once the camera is on.
 */

// From this site. Left alone, the reader downloads this from another one.
const READER = new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url).href;
prepareZXingModule({ overrides: { locateFile: (path: string, folder: string) => (path.endsWith(".wasm") ? READER : folder + path) } });

export async function scanCode(picture: ImageData): Promise<string | null> {
  const [code] = await readBarcodes(picture, { formats: ["EAN13", "EAN8", "UPCA", "QRCode"], maxNumberOfSymbols: 1 });
  return code?.text || null;
}
