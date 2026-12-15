import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const SUPPORTED_EXTENSIONS = ['.pdf', '.docx', '.pptx', '.xlsx', '.xls', '.csv'];

export function isSupportedFile(filename) {
  const lower = filename.toLowerCase();
  return SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

async function extractPdf(file) {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  let fullText = '';

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    fullText += `[Page ${p}]\n` + content.items.map((item) => item.str).join(' ') + '\n\n';
  }
  return fullText;
}

async function extractDocx(file) {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value || '';
}

async function extractPptx(file) {
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  // Find all slide XML files and sort them numerically (slide1.xml, slide2.xml, ...)
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml/)[1], 10);
      const numB = parseInt(b.match(/slide(\d+)\.xml/)[1], 10);
      return numA - numB;
    });

  const parser = new DOMParser();
  let fullText = '';

  for (let i = 0; i < slideFiles.length; i++) {
    const xmlStr = await zip.files[slideFiles[i]].async('string');
    const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
    const textNodes = xmlDoc.getElementsByTagName('a:t');
    const slideText = Array.from(textNodes)
      .map((node) => node.textContent)
      .join(' ')
      .trim();

    if (slideText) {
      fullText += `[Slide ${i + 1}]\n${slideText}\n\n`;
    }
  }
  return fullText;
}

async function extractSpreadsheet(file) {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  let fullText = '';

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    if (csv.trim()) {
      fullText += `[Sheet: ${sheetName}]\n${csv}\n\n`;
    }
  }
  return fullText;
}

export async function extractDocumentText(file) {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.pdf')) return extractPdf(file);
  if (lower.endsWith('.docx')) return extractDocx(file);  // Only support .docx, not .doc
  if (lower.endsWith('.pptx')) return extractPptx(file);
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
    return extractSpreadsheet(file);
  }
  return '';
}
