/**
 * Minimal, dependency-free, 100% offline single-page PDF generator.
 * Embeds a JPEG image stream cleanly inside a standard PDF 1.4 document
 * sized identically to the rendered Report Card aspect ratio.
 */
export function buildSinglePageImagePdf(
  jpegBytes: Uint8Array,
  imageWidthPx: number,
  imageHeightPx: number,
): Blob {
  const encoder = new TextEncoder();
  const pageWidthPt = 595.28; // Standard A4 width in PDF points
  const aspect = imageHeightPx > 0 && imageWidthPx > 0 ? imageHeightPx / imageWidthPx : 1.25;
  const pageHeightPt = Math.round(pageWidthPt * aspect * 100) / 100;

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // index 0 unused (free object)
  let byteLength = 0;

  const pushText = (str: string) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    byteLength += bytes.byteLength;
  };

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    byteLength += bytes.byteLength;
  };

  pushText('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // 1: Catalog
  offsets.push(byteLength);
  pushText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets.push(byteLength);
  pushText('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page
  offsets.push(byteLength);
  pushText(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n`,
  );

  // 4: Page drawing stream
  const drawCmd = `q\n${pageWidthPt} 0 0 ${pageHeightPt} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(byteLength);
  pushText(`4 0 obj\n<< /Length ${drawCmd.length} >>\nstream\n${drawCmd}endstream\nendobj\n`);

  // 5: JPEG Image XObject
  offsets.push(byteLength);
  pushText(
    `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${Math.round(imageWidthPx)} /Height ${Math.round(imageHeightPx)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushText('\nendstream\nendobj\n');

  // xref
  const xrefStart = byteLength;
  pushText(`xref\n0 ${offsets.length}\n`);
  pushText('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushText(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushText(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const blobParts: BlobPart[] = chunks.map((chunk) => {
    const copy = new Uint8Array(chunk.byteLength);
    copy.set(chunk);
    return copy.buffer;
  });

  return new Blob(blobParts, { type: 'application/pdf' });
}
