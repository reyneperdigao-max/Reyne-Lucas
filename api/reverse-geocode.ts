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

function normalizeCompare(value?: string): string {
  if (!value) return '';
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeBrStateToUf(rawState?: string, isoSubdivision?: string): string {
  if (isoSubdivision && /^BR-[A-Z]{2}$/i.test(isoSubdivision.trim())) {
    return isoSubdivision.trim().slice(3, 5).toUpperCase();
  }
  if (!rawState) return '';
  const trimmed = rawState.trim();
  if (/^[A-Za-z]{2}$/.test(trimmed)) return trimmed.toUpperCase();
  const norm = normalizeCompare(trimmed);
  return BR_STATE_TO_UF[norm] || '';
}

function sanitizeDistinctField(value: string, forbidden: Set<string>): string {
  const clean = value.trim();
  if (!clean) return '';
  const norm = normalizeCompare(clean);
  if (!norm || forbidden.has(norm)) return '';
  return clean;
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

    const cepRaw = (addr.postcode || '').replace(/\D/g, '');
    const cep = cepRaw.length === 8 ? cepRaw : '';
    let city = (addr.city || addr.town || addr.municipality || addr.village || addr.county || '')
      .trim()
      .slice(0, 100);
    let state = normalizeBrStateToUf(addr.state, addr['ISO3166-2-lvl4']);

    // Build set of municipality/state names that must never be mistakenly mapped to bairro or rua
    const forbiddenPlaceNames = new Set<string>(
      [
        city,
        addr.city,
        addr.town,
        addr.municipality,
        addr.village,
        addr.county,
        addr.state,
        addr.state_district,
        addr.region,
        addr.country
      ]
        .map((v) => normalizeCompare(v))
        .filter(Boolean)
    );

    const rawStreet = (addr.road || addr.pedestrian || addr.residential || addr.footway || addr.street || '')
      .trim()
      .slice(0, 140);
    let street = sanitizeDistinctField(rawStreet, forbiddenPlaceNames);

    const neighborhoodCandidates = [
      addr.neighbourhood,
      addr.suburb,
      addr.quarter,
      addr.city_district,
      addr.hamlet
    ];
    let neighborhood = '';
    for (const candidate of neighborhoodCandidates) {
      const cleaned = sanitizeDistinctField((candidate || '').slice(0, 100), forbiddenPlaceNames);
      if (cleaned) {
        neighborhood = cleaned;
        break;
      }
    }

    // If Nominatim returned a valid 8-digit CEP with missing street/neighborhood/city/state, enrich via ViaCEP
    if (cep.length === 8 && (!street || !neighborhood || !city || !state)) {
      try {
        const viaCepController = new AbortController();
        const viaCepTimeout = setTimeout(() => viaCepController.abort(), 5000);
        const viaCepRes = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
          headers: { Accept: 'application/json' },
          signal: viaCepController.signal
        });
        clearTimeout(viaCepTimeout);

        if (viaCepRes.ok) {
          const viaCep = (await viaCepRes.json()) as {
            erro?: boolean;
            logradouro?: string;
            bairro?: string;
            localidade?: string;
            uf?: string;
          };
          if (viaCep && !viaCep.erro) {
            if (!city && viaCep.localidade) {
              city = viaCep.localidade.trim().slice(0, 100);
              forbiddenPlaceNames.add(normalizeCompare(city));
            }
            if (!state && viaCep.uf) {
              state = normalizeBrStateToUf(viaCep.uf);
            }
            if (viaCep.localidade) {
              forbiddenPlaceNames.add(normalizeCompare(viaCep.localidade));
            }
            if (!street && viaCep.logradouro) {
              street = sanitizeDistinctField(viaCep.logradouro.slice(0, 140), forbiddenPlaceNames);
            }
            if (!neighborhood && viaCep.bairro) {
              neighborhood = sanitizeDistinctField(viaCep.bairro.slice(0, 100), forbiddenPlaceNames);
            }
          }
        }
      } catch {
        // Keep Nominatim values without failing the GPS response
      }
    }

    let resolvedCep = cep.length === 8 ? cep : '';

    // If Nominatim did not return a postcode, try ViaCEP search by street, neighborhood, or unique city CEP
    if (!resolvedCep && state && city) {
      const searchViaCep = async (query: string) => {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 5000);
          const url = `https://viacep.com.br/ws/${encodeURIComponent(state)}/${encodeURIComponent(city)}/${encodeURIComponent(query)}/json/`;
          const r = await fetch(url, {
            headers: { Accept: 'application/json' },
            signal: ctrl.signal
          });
          clearTimeout(t);
          if (!r.ok) return [];
          const json = (await r.json()) as unknown;
          return Array.isArray(json)
            ? (json as Array<{
                cep?: string;
                logradouro?: string;
                bairro?: string;
                localidade?: string;
                uf?: string;
              }>)
            : [];
        } catch {
          return [];
        }
      };

      const pickExact = (
        list: Array<{ cep?: string; logradouro?: string; bairro?: string; localidade?: string; uf?: string }>,
        mode: 'street' | 'neighborhood' | 'city'
      ) => {
        if (!list.length) return null;
        const cleanDigits = (v?: string) => (v || '').replace(/\D/g, '').slice(0, 8);
        if (mode === 'street') {
          const neighNorm = normalizeCompare(neighborhood);
          const byNeigh = neighNorm
            ? list.find((item) => normalizeCompare(item.bairro) === neighNorm && cleanDigits(item.cep).length === 8)
            : undefined;
          if (byNeigh) return byNeigh;
          const streetNorm = normalizeCompare(street);
          const exactStreet = list.filter(
            (item) => normalizeCompare(item.logradouro) === streetNorm && cleanDigits(item.cep).length === 8
          );
          if (exactStreet.length === 1) return exactStreet[0];
          if (list.length === 1 && cleanDigits(list[0].cep).length === 8) return list[0];
          return null;
        }
        if (mode === 'neighborhood') {
          const valid = list.filter((item) => cleanDigits(item.cep).length === 8);
          if (valid.length === 1) return valid[0];
          return null;
        }
        // Unique city CEP (e.g., smaller Brazilian municipalities where ViaCEP returns one generic CEP without street)
        const cityOnly = list.filter(
          (item) =>
            cleanDigits(item.cep).length === 8 &&
            !(item.logradouro || '').trim() &&
            !(item.bairro || '').trim()
        );
        if (cityOnly.length === 1) return cityOnly[0];
        if (list.length === 1 && cleanDigits(list[0].cep).length === 8 && !(list[0].logradouro || '').trim()) {
          return list[0];
        }
        return null;
      };

      let found: { cep?: string; logradouro?: string; bairro?: string; localidade?: string; uf?: string } | null = null;
      if (street.length >= 3) {
        const list = await searchViaCep(street);
        found = pickExact(list, 'street');
      }
      if (!found && neighborhood.length >= 3) {
        const list = await searchViaCep(neighborhood);
        found = pickExact(list, 'neighborhood');
      }
      if (!found && city.length >= 3) {
        const list = await searchViaCep(city);
        found = pickExact(list, 'city');
      }

      if (found) {
        const foundCep = (found.cep || '').replace(/\D/g, '').slice(0, 8);
        if (foundCep.length === 8) {
          resolvedCep = foundCep;
          if (!street && found.logradouro) {
            street = sanitizeDistinctField(found.logradouro.slice(0, 140), forbiddenPlaceNames);
          }
          if (!neighborhood && found.bairro) {
            neighborhood = sanitizeDistinctField(found.bairro.slice(0, 100), forbiddenPlaceNames);
          }
        }
      }
    }

    // Final safety guarantee: never map city/state into neighborhood or street
    if (city) forbiddenPlaceNames.add(normalizeCompare(city));
    neighborhood = sanitizeDistinctField(neighborhood, forbiddenPlaceNames);
    street = sanitizeDistinctField(street, forbiddenPlaceNames);

    if (!street && !neighborhood && !city && !state && resolvedCep.length !== 8) {
      res.status(404).json({ error: 'Não encontramos um endereço completo neste ponto.' });
      return;
    }

    res.status(200).json({
      cep: resolvedCep.length === 8 ? resolvedCep : '',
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
