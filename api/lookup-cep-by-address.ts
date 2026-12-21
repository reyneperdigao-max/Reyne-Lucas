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

function normalizeBrStateToUf(rawState?: string): string {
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
      res.status(400).json({ error: 'Dados de endereço inválidos.' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as Record<string, unknown>;
  }

  const state = normalizeBrStateToUf(typeof body.state === 'string' ? body.state : '');
  const city = typeof body.city === 'string' ? body.city.trim().slice(0, 80) : '';
  const street = typeof body.street === 'string' ? body.street.trim().slice(0, 100) : '';

  if (!state || city.length < 2 || street.length < 3) {
    res.status(400).json({ error: 'Informe estado (UF), cidade e rua para consultar o CEP.' });
    return;
  }

  try {
    const url = `https://viacep.com.br/ws/${encodeURIComponent(state)}/${encodeURIComponent(city)}/${encodeURIComponent(street)}/json/`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    const upstream = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (!upstream.ok) {
      res.status(502).json({ error: 'Consulta de CEP indisponível agora.' });
      return;
    }

    const list = (await upstream.json()) as Array<{
      cep?: string;
      logradouro?: string;
      bairro?: string;
      localidade?: string;
      uf?: string;
    }>;

    if (!Array.isArray(list) || list.length === 0) {
      res.status(404).json({ error: 'CEP não localizado para este endereço.' });
      return;
    }

    const best = list[0];
    const cepDigits = (best.cep || '').replace(/\D/g, '').slice(0, 8);
    if (cepDigits.length !== 8) {
      res.status(404).json({ error: 'CEP não localizado.' });
      return;
    }

    const resolvedCity = (best.localidade || '').trim().slice(0, 100);
    const resolvedState = normalizeBrStateToUf(best.uf) || state;
    const normCompare = (v: string) =>
      v
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    const cityNorm = normCompare(resolvedCity);
    const stateNorm = normCompare(resolvedState);

    const rawStreet = (best.logradouro || '').trim().slice(0, 140);
    const streetNorm = normCompare(rawStreet);
    const resolvedStreet =
      rawStreet && streetNorm !== cityNorm && streetNorm !== stateNorm ? rawStreet : '';

    const rawNeighborhood = (best.bairro || '').trim().slice(0, 100);
    const neighNorm = normCompare(rawNeighborhood);
    const resolvedNeighborhood =
      rawNeighborhood && neighNorm !== cityNorm && neighNorm !== stateNorm ? rawNeighborhood : '';

    res.status(200).json({
      cep: cepDigits,
      street: resolvedStreet,
      neighborhood: resolvedNeighborhood,
      city: resolvedCity,
      state: resolvedState
    });
  } catch (err: unknown) {
    console.error('[api/lookup-cep-by-address]', err instanceof Error ? err.message : 'Unknown error');
    res.status(502).json({ error: 'Não foi possível consultar o CEP agora.' });
  }
}
