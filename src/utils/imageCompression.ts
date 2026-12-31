const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp'
]);

const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const DEFAULT_MAX_DATA_URL_LENGTH = 280000; // ~210 KB binary JPEG, safely under Firestore 1 MiB doc limit

export interface CompressedImageResult {
  dataUrl: string;
  fileName: string;
  approxBytes: number;
  width: number;
  height: number;
}

export function validateImageFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const hasAllowedExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);

  if (!ALLOWED_MIME_TYPES.has(mime) && !(mime === '' && hasAllowedExt)) {
    return 'Formato inválido. Envie uma imagem JPG, PNG ou WEBP.';
  }

  if (file.size === 0) {
    return 'O arquivo selecionado está vazio. Escolha outra foto.';
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    return 'A imagem excede o limite de 10 MB. Envie uma foto menor.';
  }

  return null;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível ler a imagem selecionada.'));
    };
    img.src = url;
  });
}

export async function compressDocumentImage(
  file: File,
  maxDimension = 1024,
  maxDataUrlLength = DEFAULT_MAX_DATA_URL_LENGTH
): Promise<CompressedImageResult> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const img = await loadImageFromFile(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  if (!srcWidth || !srcHeight) {
    throw new Error('Dimensões inválidas na imagem selecionada.');
  }

  const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  let targetWidth = Math.max(1, Math.round(srcWidth * scale));
  let targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível processar a imagem neste navegador.');
  }

  const render = (w: number, h: number, quality: number) => {
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#0B0D12';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  };

  const qualities = [0.78, 0.68, 0.58, 0.48, 0.38];
  let dataUrl = '';

  for (const q of qualities) {
    dataUrl = render(targetWidth, targetHeight, q);
    if (dataUrl.length <= maxDataUrlLength) {
      break;
    }
  }

  // Fallback downscale if still over target size
  if (dataUrl.length > maxDataUrlLength) {
    targetWidth = Math.max(320, Math.round(targetWidth * 0.72));
    targetHeight = Math.max(240, Math.round(targetHeight * 0.72));
    dataUrl = render(targetWidth, targetHeight, 0.48);
  }

  if (dataUrl.length > maxDataUrlLength) {
    targetWidth = Math.max(240, Math.round(targetWidth * 0.7));
    targetHeight = Math.max(180, Math.round(targetHeight * 0.7));
    dataUrl = render(targetWidth, targetHeight, 0.4);
  }

  if (dataUrl.length > maxDataUrlLength) {
    throw new Error('A foto ficou grande demais mesmo após compressão. Tente tirar uma foto mais simples.');
  }

  const approxBytes = Math.round(((dataUrl.length - 'data:image/jpeg;base64,'.length) * 3) / 4);
  const cleanName = (file.name || 'documento.jpg').replace(/[^\w.\- ()]/g, '_').slice(0, 120);

  return {
    dataUrl,
    fileName: cleanName,
    approxBytes,
    width: targetWidth,
    height: targetHeight
  };
}

export function isValidJpegDataUrl(value: unknown, minLen = 100, maxLen = 320000): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('data:image/jpeg;base64,') &&
    value.length >= minLen &&
    value.length <= maxLen
  );
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.max(0, Math.round((base64.length * 3) / 4));
}

function loadImageFromDataUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível reprocessar a imagem.'));
    img.src = src;
  });
}

/**
 * Ensures an existing image data URL (e.g. restored from draft or camera capture)
 * is a JPEG strictly under maxDataUrlLength before submitting to Firestore.
 */
export async function recompressJpegDataUrl(
  dataUrl: string,
  maxDimension = 1024,
  maxDataUrlLength = 240000
): Promise<string> {
  if (isValidJpegDataUrl(dataUrl, 100, maxDataUrlLength)) {
    return dataUrl;
  }

  const img = await loadImageFromDataUrl(dataUrl);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error('Dimensões inválidas na imagem capturada.');
  }

  const scale0 = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  let targetWidth = Math.max(120, Math.round(srcWidth * scale0));
  let targetHeight = Math.max(90, Math.round(srcHeight * scale0));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível comprimir a imagem neste navegador.');
  }

  const render = (w: number, h: number, quality: number) => {
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#0B0D12';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  };

  let out = '';
  const qualities = [0.76, 0.66, 0.56, 0.46, 0.36];
  for (const q of qualities) {
    out = render(targetWidth, targetHeight, q);
    if (out.length <= maxDataUrlLength) {
      return out;
    }
  }

  for (let pass = 0; pass < 5 && out.length > maxDataUrlLength; pass += 1) {
    targetWidth = Math.max(160, Math.round(targetWidth * 0.78));
    targetHeight = Math.max(120, Math.round(targetHeight * 0.78));
    out = render(targetWidth, targetHeight, Math.max(0.32, 0.54 - pass * 0.05));
    if (out.length <= maxDataUrlLength) {
      return out;
    }
  }

  if (out.length > maxDataUrlLength) {
    throw new Error('Uma das fotos ficou grande demais mesmo após compressão automática. Tire uma nova foto mais simples.');
  }
  return out;
}

export function captureVideoFrameAsJpeg(
  video: HTMLVideoElement,
  maxWidth = 360,
  quality = 0.62,
  mirror = true,
  maxDataUrlLength = 80000
): string {
  const vw = video.videoWidth || 480;
  const vh = video.videoHeight || 360;
  const baseScale = Math.min(1, maxWidth / vw);
  let w = Math.max(1, Math.round(vw * baseScale));
  let h = Math.max(1, Math.round(vh * baseScale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const render = (width: number, height: number, q: number): string => {
    canvas.width = width;
    canvas.height = height;
    ctx.save();
    if (mirror) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);
    ctx.restore();
    return canvas.toDataURL('image/jpeg', q);
  };

  let dataUrl = render(w, h, quality);
  if (dataUrl.length <= maxDataUrlLength) return dataUrl;

  const qualitySteps = [
    Math.max(0.4, Number((quality - 0.14).toFixed(2))),
    Math.max(0.36, Number((quality - 0.24).toFixed(2))),
    0.4
  ];
  for (const q of qualitySteps) {
    dataUrl = render(w, h, q);
    if (dataUrl.length <= maxDataUrlLength) return dataUrl;
  }

  for (let pass = 0; pass < 4 && dataUrl.length > maxDataUrlLength; pass += 1) {
    w = Math.max(160, Math.round(w * 0.78));
    h = Math.max(120, Math.round(h * 0.78));
    dataUrl = render(w, h, Math.max(0.35, 0.52 - pass * 0.04));
    if (dataUrl.length <= maxDataUrlLength) return dataUrl;
  }

  return dataUrl;
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
