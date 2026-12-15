/**
 * Serverless-safe PDF text extraction and page counting.
 *
 * `pdf-parse` v2 delegates to `pdfjs-dist`, whose Node build accesses
 * `new DOMMatrix()` at module evaluation time and throws `ReferenceError`
 * on Linux serverless runtimes (like Vercel) where `@napi-rs/canvas` is absent.
 * We install minimal DOM geometry polyfills and load `pdf-parse` dynamically
 * so routes that do not actively parse PDFs never even evaluate `pdfjs-dist`.
 */

function ensurePdfDomPolyfills(): void {
  const g = globalThis as Record<string, unknown>;

  if (typeof g.DOMMatrix === 'undefined') {
    g.DOMMatrix = class DOMMatrix {
      a = 1;
      b = 0;
      c = 0;
      d = 1;
      e = 0;
      f = 0;

      constructor(init?: number[] | string) {
        if (Array.isArray(init) && init.length >= 6) {
          [this.a, this.b, this.c, this.d, this.e, this.f] = init;
        }
      }

      multiplySelf(): this {
        return this;
      }
      preMultiplySelf(): this {
        return this;
      }
      translate(): this {
        return this;
      }
      scale(): this {
        return this;
      }
      invertSelf(): this {
        return this;
      }
    };
  }

  if (typeof g.ImageData === 'undefined') {
    g.ImageData = class ImageData {
      width: number;
      height: number;
      data: Uint8ClampedArray;

      constructor(width = 0, height = 0) {
        this.width = width;
        this.height = height;
        this.data = new Uint8ClampedArray(0);
      }
    };
  }

  if (typeof g.Path2D === 'undefined') {
    g.Path2D = class Path2D {
      addPath(): void {
        // No-op stub for text-only PDF parsing
      }
    };
  }
}

export async function extractPdfDetails(pdfBuffer: Buffer): Promise<{
  text: string;
  pageCount?: number;
}> {
  ensurePdfDomPolyfills();
  const { PDFParse } = await import('pdf-parse');
  const parser = new PDFParse({ data: pdfBuffer });
  const parsed = await parser.getText();
  return {
    text: parsed.text || '',
    pageCount: typeof parsed.total === 'number' ? parsed.total : undefined,
  };
}

export async function countPdfPages(pdfBuffer: Buffer): Promise<number | undefined> {
  try {
    const { pageCount } = await extractPdfDetails(pdfBuffer);
    if (typeof pageCount === 'number' && pageCount > 0) {
      return pageCount;
    }
  } catch {
    // Fall back to lightweight PDF dictionary scan below
  }

  try {
    const raw = pdfBuffer.toString('latin1');
    const matches = raw.match(/\/Type\s*\/Page(?![a-zA-Z])/g);
    if (matches && matches.length > 0) {
      return matches.length;
    }
  } catch {
    // Ignore scan errors
  }

  return undefined;
}
