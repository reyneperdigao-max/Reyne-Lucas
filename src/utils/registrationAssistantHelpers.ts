import { PROFESSIONS_LIST } from '../data/professions';
import { formatBRL, formatCEP, formatCPF, formatBrPhone } from './brFormatters';

export type AssistantStage =
  | 'personal'
  | 'address'
  | 'profession'
  | 'income'
  | 'amount'
  | 'receiving'
  | 'document'
  | 'liveness'
  | 'terms'
  | 'general';

export interface ExtractedRegistrationFields {
  fullName?: string;
  cpf?: string;
  phone?: string;
  email?: string;
  cep?: string;
  street?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  profession?: string;
  monthlyIncome?: number;
  requestedAmount?: number;
  pixKeyType?: 'CPF' | 'Celular' | 'E-mail' | 'Aleatória';
  pixKey?: string;
  bankName?: string;
  bankAgency?: string;
  bankAccount?: string;
  accountType?: 'Corrente' | 'Poupança';
  notes?: string;
}

export interface StageConfig {
  label: string;
  greeting: string;
  suggestions: string[];
}

export const STAGE_CONFIG: Record<AssistantStage, StageConfig> = {
  personal: {
    label: 'Dados Pessoais',
    greeting:
      'Você pode tirar dúvidas ou digitar/falar seus dados aqui que eu preencho para você conferir.',
    suggestions: [
      'Como preencher meus dados?',
      'Meu telefone precisa ter DDD?',
      'Meu progresso fica salvo?'
    ]
  },
  address: {
    label: 'Endereço',
    greeting:
      'Tire dúvidas sobre CEP/número ou diga seu endereço completo para preenchermos juntos.',
    suggestions: [
      'Não sei meu CEP, o que faço?',
      'Moro sem número, como preencher?',
      'O que colocar em complemento?'
    ]
  },
  profession: {
    label: 'Profissão',
    greeting:
      'Posso ajudar a escolher sua profissão ou preencher automaticamente se você me disser o que faz.',
    suggestions: [
      'Sou autônomo, o que coloco?',
      'Não achei minha profissão na lista',
      'Sou aposentado ou pensionista'
    ]
  },
  income: {
    label: 'Renda mensal',
    greeting:
      'Tire dúvidas sobre renda ou informe quanto recebe por mês para preenchermos aqui.',
    suggestions: [
      'Minha renda varia todo mês',
      'Preciso enviar comprovante agora?',
      'Qual valor devo informar?'
    ]
  },
  amount: {
    label: 'Valor do empréstimo',
    greeting: 'Posso explicar a simulação ou ajudar você a informar o valor desejado.',
    suggestions: [
      'Como funciona o juros de 10%?',
      'Posso escolher outro valor?',
      'Enviar já aprova o empréstimo?'
    ]
  },
  receiving: {
    label: 'Recebimento',
    greeting: 'Informe como prefere receber (PIX ou conta bancária) ou tire suas dúvidas.',
    suggestions: [
      'A conta pode ser de outra pessoa?',
      'Qual chave PIX devo usar?',
      'Posso informar conta poupança?'
    ]
  },
  document: {
    label: 'Documentação',
    greeting: 'Veja como enviar a foto da frente do seu documento de forma nítida.',
    suggestions: [
      'Como tirar a foto do documento?',
      'Posso enviar RG ou CNH?',
      'A foto saiu escura ou com reflexo'
    ]
  },
  liveness: {
    label: 'Verificação facial',
    greeting: 'Se a verificação facial não avançar, posso orientar passo a passo.',
    suggestions: [
      'A facial não está passando',
      'Por que precisa virar o rosto?',
      'Minha câmera não abriu'
    ]
  },
  terms: {
    label: 'Termo e envio',
    greeting: 'Tem alguma dúvida antes de aceitar o termo e finalizar o cadastro?',
    suggestions: [
      'Enviar já aprova o empréstimo?',
      'O que significa 10% ao mês?',
      'Meu progresso fica salvo?'
    ]
  },
  general: {
    label: 'Cadastro',
    greeting:
      'Tire dúvidas ou fale seus dados (ex.: nome, endereço, profissão e renda) para preencher o cadastro.',
    suggestions: [
      'Como tirar a foto do documento?',
      'A facial não está passando',
      'Sou autônomo, o que coloco?'
    ]
  }
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Matches a spoken/typed profession against the canonical dropdown list.
 * Falls back cleanly to "Outra Profissão" + customProfession when no exact match exists.
 */
export function matchProfessionOption(raw: string): {
  profession: string;
  customProfession: string;
} {
  const cleaned = raw.trim();
  const norm = normalizeText(cleaned);
  if (!norm) return { profession: '', customProfession: '' };

  // Quick synonym aliases common in natural Portuguese
  const aliases: Array<{ match: string[]; target: string }> = [
    { match: ['uber', '99', 'motorista de app', 'aplicativo'], target: 'Motorista de Aplicativo (Uber / 99)' },
    { match: ['autonomo', 'autonoma', 'por conta'], target: 'Autônomo(a)' },
    { match: ['mei', 'microempreendedor'], target: 'Microempreendedor Individual (MEI)' },
    { match: ['pedreiro', 'pedreira', 'obra'], target: 'Pedreiro(a)' },
    { match: ['servente', 'ajudante'], target: 'Servente / Ajudante de Obra' },
    { match: ['diarista', 'domestica', 'faxineira'], target: 'Diarista / Empregada Doméstica' },
    { match: ['motoboy', 'entregador', 'ifood'], target: 'Motoboy / Entregador(a)' },
    { match: ['aposentado', 'aposentada'], target: 'Aposentado(a)' },
    { match: ['pensionista'], target: 'Pensionista' },
    { match: ['cabeleireiro', 'cabeleireira', 'barbeiro'], target: 'Cabeleireiro(a) / Barbeiro(a)' },
    { match: ['manicure', 'pedicure', 'nail'], target: 'Manicure / Pedicure / Nail Designer' },
    { match: ['mecanico', 'mecanica'], target: 'Mecânico(a) Automotivo' },
    { match: ['seguranca', 'vigilante'], target: 'Vigilante / Segurança Patrimonial' },
    { match: ['lojista', 'comerciante'], target: 'Comerciante / Lojista' },
    { match: ['garcom', 'garconete'], target: 'Garçom / Garçonete' },
    { match: ['servidor', 'funcionalismo', 'funcionario publico'], target: 'Servidor(a) Público(a)' }
  ];

  for (const alias of aliases) {
    if (alias.match.some((m) => norm === m || norm.includes(m))) {
      return { profession: alias.target, customProfession: '' };
    }
  }

  for (const item of PROFESSIONS_LIST) {
    if (item.name === 'Outra Profissão') continue;
    const itemNorm = normalizeText(item.name).replace(/\(a\)/g, '');
    const tokens = itemNorm.split(/[\/,]/).map((t) => t.trim()).filter(Boolean);
    if (
      itemNorm === norm ||
      tokens.some((tok) => tok === norm || (norm.length >= 4 && tok.includes(norm)))
    ) {
      return { profession: item.name, customProfession: '' };
    }
  }

  return {
    profession: 'Outra Profissão',
    customProfession: cleaned.slice(0, 80)
  };
}

/**
 * Local instant FAQ fallback for the most common questions when the AI service
 * is temporarily busy or unreachable.
 */
export function getLocalFaqFallback(question: string, stage: AssistantStage): string | null {
  const q = normalizeText(question);

  if (q.includes('cep')) {
    return 'Se não souber o CEP agora, você pode preencher rua, bairro, cidade e estado manualmente. Se lembrar o CEP depois, basta digitá-lo que o endereço é preenchido automaticamente.';
  }
  if (q.includes('sem numero') || q.includes('nao tem numero') || q.includes('nao tenho numero')) {
    return 'Se sua casa não tem número, digite apenas S/N no campo "Número" e complete o restante do endereço normalmente.';
  }
  if (q.includes('complemento')) {
    return 'O complemento é opcional. Você pode colocar informações como "Casa", "Apto 12", "Bloco B", "Fundos" ou deixar em branco.';
  }
  if (
    q.includes('foto') ||
    q.includes('documento') ||
    q.includes('rg') ||
    q.includes('cnh') ||
    q.includes('escura') ||
    q.includes('reflexo') ||
    q.includes('legivel')
  ) {
    return 'Você pode enviar apenas a FRENTE do RG ou CNH. Retire do plástico, apoie em local plano e bem iluminado, evite usar flash para não dar reflexo e deixe nome, foto e dados bem legíveis.';
  }
  if (
    q.includes('facial') ||
    q.includes('rosto') ||
    q.includes('camera') ||
    q.includes('prova de vida') ||
    q.includes('nao esta passando') ||
    q.includes('virar')
  ) {
    return 'Fique em um local bem claro, sem boné ou óculos escuros, e olhe com os olhos abertos para a câmera. Centralize o rosto e gire devagar para o lado pedido. Se a câmera não abrir, verifique se permitiu o acesso no navegador.';
  }
  if (
    q.includes('autonomo') ||
    q.includes('profissao') ||
    q.includes('nao achei') ||
    q.includes('aposentado') ||
    q.includes('pensionista')
  ) {
    return 'Procure sua atividade na lista (há opções como Autônomo(a), Aposentado(a), Pensionista e Motorista de Aplicativo). Se não encontrar exatamente, selecione "Outra Profissão" e escreva sua atividade.';
  }
  if (
    q.includes('renda') ||
    q.includes('varia') ||
    q.includes('comprovante') ||
    q.includes('holerite') ||
    q.includes('quanto ganho')
  ) {
    return 'Informe a média aproximada que você recebe por mês. Se sua renda variar, faça uma média dos últimos meses. Não é preciso anexar holerite ou comprovante de renda nesta etapa.';
  }
  if (q.includes('aprova') || q.includes('garante') || q.includes('limite') || q.includes('prazo')) {
    return 'O envio do cadastro serve para análise de crédito e não garante aprovação automática ou limite. Após enviar, seu consultor analisará os dados e retornará para você.';
  }
  if (q.includes('10%') || q.includes('juros') || q.includes('simulacao') || q.includes('renovacao')) {
    return 'Na simulação de 10% ao mês, os juros são calculados sobre o valor solicitado para 30 dias. Ao vencer, você pode quitar o total ou pagar apenas os juros para renovar por mais 30 dias.';
  }
  if (q.includes('pix') || q.includes('conta') || q.includes('outra pessoa') || q.includes('titular') || q.includes('poupanca')) {
    return 'A chave PIX ou conta bancária (corrente ou poupança) precisa estar obrigatoriamente no seu próprio nome e CPF. Você pode usar CPF, celular, e-mail ou chave aleatória.';
  }
  if (q.includes('salvo') || q.includes('fechar') || q.includes('continuar') || q.includes('depois')) {
    return 'Sim, o que você preencher fica salvo automaticamente neste link. Se fechar ou recarregar a página, poderá continuar exatamente de onde parou.';
  }
  if (q.includes('ddd') || q.includes('telefone') || q.includes('whatsapp')) {
    return 'Informe seu número com DDD (exemplo: (11) 99999-9999), de preferência com WhatsApp, para facilitar o contato sobre a análise.';
  }
  if (q.includes('meus dados') || q.includes('preencher')) {
    return 'Preencha nome completo, CPF válido, telefone com DDD, e-mail e endereço residencial. Você também pode digitar ou falar seus dados aqui no chat que eu ajudo a preencher.';
  }

  // Stage-specific gentle fallback only for short/generic help prompts
  if (stage === 'document') {
    return 'Envie uma foto nítida apenas da frente do RG ou CNH, fora do plástico e em local bem iluminado, sem reflexo.';
  }
  if (stage === 'liveness') {
    return 'Para a verificação facial, vá para um lugar claro, mantenha os olhos abertos e gire o rosto devagar quando solicitado.';
  }
  if (stage === 'address') {
    return 'Informe o CEP para preencher automaticamente. Se não souber, digite rua, bairro, cidade e estado; sem número, use S/N.';
  }

  return null;
}

export function formatFilledFieldsSummary(
  fields: ExtractedRegistrationFields
): Array<{ label: string; value: string }> {
  const items: Array<{ label: string; value: string }> = [];
  if (fields.fullName) items.push({ label: 'Nome', value: fields.fullName });
  if (fields.cpf) items.push({ label: 'CPF', value: formatCPF(fields.cpf) });
  if (fields.phone) items.push({ label: 'Telefone', value: formatBrPhone(fields.phone) });
  if (fields.email) items.push({ label: 'E-mail', value: fields.email });
  if (fields.cep) items.push({ label: 'CEP', value: formatCEP(fields.cep) });
  if (fields.street) items.push({ label: 'Rua', value: fields.street });
  if (fields.number) items.push({ label: 'Número', value: fields.number });
  if (fields.complement) items.push({ label: 'Complemento', value: fields.complement });
  if (fields.neighborhood) items.push({ label: 'Bairro', value: fields.neighborhood });
  if (fields.city) items.push({ label: 'Cidade', value: fields.city });
  if (fields.state) items.push({ label: 'Estado', value: fields.state });
  if (fields.profession) {
    const matched = matchProfessionOption(fields.profession);
    items.push({
      label: 'Profissão',
      value:
        matched.profession === 'Outra Profissão' && matched.customProfession
          ? matched.customProfession
          : matched.profession || fields.profession
    });
  }
  if (fields.monthlyIncome !== undefined) {
    items.push({ label: 'Renda mensal', value: formatBRL(fields.monthlyIncome) });
  }
  if (fields.requestedAmount !== undefined) {
    items.push({ label: 'Valor solicitado', value: formatBRL(fields.requestedAmount) });
  }
  if (fields.pixKeyType) items.push({ label: 'Tipo de PIX', value: fields.pixKeyType });
  if (fields.pixKey) items.push({ label: 'Chave PIX', value: fields.pixKey });
  if (fields.bankName) items.push({ label: 'Banco', value: fields.bankName });
  if (fields.bankAgency) items.push({ label: 'Agência', value: fields.bankAgency });
  if (fields.bankAccount) items.push({ label: 'Conta', value: fields.bankAccount });
  if (fields.accountType) items.push({ label: 'Tipo de conta', value: fields.accountType });
  if (fields.notes) items.push({ label: 'Observações', value: fields.notes });
  return items;
}
