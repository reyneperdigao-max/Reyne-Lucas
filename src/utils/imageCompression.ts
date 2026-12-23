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

export function captureVideoFrameAsJpeg(
  video: HTMLVideoElement,
  maxWidth = 360,
  quality = 0.62,
  mirror = true,
  maxDataUrlLength = 75000
): string {
  const vw = video.videoWidth || 480;
  const vh = video.videoHeight || 360;
  const scale = Math.min(1, maxWidth / vw);
  const w = Math.max(1, Math.round(vw * scale));
  const h = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.save();
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, w, h);
  ctx.restore();

  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  if (dataUrl.length > maxDataUrlLength) {
    const midQuality = Math.max(0.55, Number((quality - 0.16).toFixed(2)));
    dataUrl = canvas.toDataURL('image/jpeg', midQuality);
  }
  if (dataUrl.length > maxDataUrlLength) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.45);
  }
  return dataUrl;
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
