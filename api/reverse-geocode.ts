interface ApiRequest {
  method?: string;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const BR_STATE_TO_UF: Record<string, string> = {
  acre: 'AC',
  alagoas: 'AL',
  amapa: 'AP',
  amazonas: 'AM',
  bahia: 'BA',
  ceara: 'CE',
  'distrito federal': 'DF',
  'espirito santo': 'ES',
  goias: 'GO',
  maranhao: 'MA',
  'mato grosso': 'MT',
  'mato grosso do sul': 'MS',
  'minas gerais': 'MG',
  para: 'PA',
  paraiba: 'PB',
  parana: 'PR',
  pernambuco: 'PE',
  piaui: 'PI',
  'rio de janeiro': 'RJ',
  'rio grande do norte': 'RN',
  'rio grande do sul': 'RS',
  rondonia: 'RO',
  roraima: 'RR',
  'santa catarina': 'SC',
  'sao paulo': 'SP',
  sergipe: 'SE',
  tocantins: 'TO'
};

function normalizeBrStateToUf(rawState?: string, isoSubdivision?: string): string {
  if (isoSubdivision && /^BR-[A-Z]{2}$/i.test(isoSubdivision.trim())) {
    return isoSubdivision.trim().slice(3, 5).toUpperCase();
  }
  if (!rawState) return '';
  const trimmed = rawState.trim();
  if (/^[A-Za-z]{2}$/.test(trimmed)) return trimmed.toUpperCase();
  const norm = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return BR_STATE_TO_UF[norm] || '';
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Método não permitido.' });
    return;
  }

  let body: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Coordenadas inválidas.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as Record<string, unknown>;
  }

  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    res.status(400).json({ error: 'Coordenadas fora do intervalo válido.' });
    return;
  }

  try {
    const targetUrl = new URL('https://nominatim.openstreetmap.org/reverse');
    targetUrl.searchParams.set('format', 'jsonv2');
    targetUrl.searchParams.set('lat', lat.toFixed(6));
    targetUrl.searchParams.set('lon', lng.toFixed(6));
    targetUrl.searchParams.set('addressdetails', '1');
    targetUrl.searchParams.set('zoom', '18');
    targetUrl.searchParams.set('accept-language', 'pt-BR');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const upstream = await fetch(targetUrl.toString(), {
      headers: {
        'User-Agent': 'NexusPrivateRegistration/1.0',
        Accept: 'application/json'
      },
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (!upstream.ok) {
      res.status(502).json({ error: 'Não foi possível consultar o endereço pela localização agora.' });
      return;
    }

    const data = (await upstream.json()) as { address?: Record<string, string | undefined> };
    const addr = data?.address || {};

    const cepDigits = (addr.postcode || '').replace(/\D/g, '').slice(0, 8);
    const street = (addr.road || addr.pedestrian || addr.residential || addr.footway || addr.street || '')
      .trim()
      .slice(0, 140);
    const neighborhood = (addr.suburb || addr.neighbourhood || addr.city_district || addr.quarter || addr.hamlet || '')
      .trim()
      .slice(0, 100);
    const city = (addr.city || addr.town || addr.municipality || addr.village || addr.county || '')
      .trim()
      .slice(0, 100);
    const state = normalizeBrStateToUf(addr.state, addr['ISO3166-2-lvl4']);

    if (!street && !city && !cepDigits) {
      res.status(404).json({ error: 'Não encontramos um endereço completo neste ponto.' });
      return;
    }

    res.status(200).json({
      cep: cepDigits.length === 8 ? cepDigits : '',
      street,
      neighborhood,
      city,
      state
    });
  } catch (err: unknown) {
    console.error('[api/reverse-geocode]', err instanceof Error ? err.message : 'Unknown error');
    res.status(502).json({ error: 'Não foi possível buscar seu endereço pela localização agora.' });
  }
}
