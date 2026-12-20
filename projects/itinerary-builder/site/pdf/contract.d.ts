export type PdfLayout = "trip-guide" | "heritage-atlas" | "journey-rajasthan" | "journey-bali";

/** What the render route reads from window.__PARYATECH_PDF__. */
export interface PdfRenderInput {
  document: Record<string, unknown>;
  layout: PdfLayout;
  brand?: Record<string, unknown>;
  optionId?: string;
  familyId?: string;
  complete: boolean;
  omitOnlineLink?: boolean;
  /** Without ".pdf"; the render route sets it as document.title. */
  fileName?: string;
}

export const PDF_LAYOUTS: readonly PdfLayout[];
export const PDF_RENDER_PATH: string;
export const PDF_MAX_BODY: number;
export const PDF_READY_TIMEOUT: number;
export const PDF_VIEWPORT: { width: number; height: number };
export const PDF_OPTIONS: { format: "A4"; printBackground: true; preferCSSPageSize: true };

export class PdfInputError extends Error {
  constructor(message: string, status?: number);
  status: number;
}

export function withoutStaffFields<T>(value: T): T;
export function assertCustomerSafe(value: unknown): void;
export function pdfFileName(value: unknown): string;
export function contentDisposition(fileName: string): string;
export function validatePdfRequest(body: unknown): { input: PdfRenderInput; fileName: string };
export function readLimitedBody(source: AsyncIterable<Uint8Array | string> | { body: ReadableStream<Uint8Array> | null }): Promise<string>;
export function parseJson(text: string): unknown;
export function allowPdfResource(url: string, origin: string): boolean;
export function pdfInitScript(input: PdfRenderInput): string;
