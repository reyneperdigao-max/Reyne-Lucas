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

export type AssistantAction =
  | 'use_location'
  | 'start_liveness'
  | 'upload_document';

export interface GuidedFallbackResult {
  text: string;
  action?: AssistantAction;
}

export interface RegistrationCompletionStatus {
  addressDone: boolean;
  professionDone: boolean;
  incomeDone: boolean;
  documentDone: boolean;
  livenessDone: boolean;
  termsAccepted: boolean;
}

export function getNextPendingStage(status: RegistrationCompletionStatus): AssistantStage {
  if (!status.addressDone) return 'address';
  if (!status.professionDone) return 'profession';
  if (!status.incomeDone) return 'income';
  if (!status.documentDone) return 'document';
  if (!status.livenessDone) return 'liveness';
  return 'terms';
}

export function inferContextualAction(
  question: string,
  stage: AssistantStage
): AssistantAction | undefined {
  const q = normalizeText(question);
  if (
    q.includes('cep') ||
    q.includes('localizacao') ||
    q.includes('gps') ||
    q.includes('nao sei meu endereco') ||
    q.includes('nao sei o endereco') ||
    q.includes('encontrar meu endereco')
  ) {
    return 'use_location';
  }
  if (
    q.includes('facial') ||
    q.includes('prova de vida') ||
    q.includes('rosto') ||
    q.includes('camera') ||
    q.includes('selfie') ||
    q.includes('biometria')
  ) {
    return 'start_liveness';
  }
  if (
    q.includes('documento') ||
    q.includes('foto') ||
    q.includes('rg') ||
    q.includes('cnh') ||
    q.includes('identidade')
  ) {
    return 'upload_document';
  }
  if (stage === 'liveness') return 'start_liveness';
  if (stage === 'document') return 'upload_document';
  return undefined;
}

/**
 * Conversational guided fallback with real interactive actions when the AI
 * service is temporarily busy or unreachable.
 */
export function getGuidedFallbackResponse(
  question: string,
  stage: AssistantStage
): GuidedFallbackResult | null {
  const q = normalizeText(question);

  if (
    q.includes('cep') ||
    q.includes('localizacao') ||
    q.includes('nao sei meu endereco') ||
    q.includes('nao sei o endereco')
  ) {
    return {
      text: 'Sem problema! Posso usar a localização do seu aparelho para encontrar seu CEP, rua, bairro, cidade e estado automaticamente. Depois você só confere e informa o número.',
      action: 'use_location'
    };
  }
  if (q.includes('sem numero') || q.includes('nao tem numero') || q.includes('nao tenho numero')) {
    return {
      text: 'Se sua casa não tem número, digite apenas S/N no campo "Número" e complete o restante do endereço normalmente. Se quiser, também posso buscar seu endereço pela localização.',
      action: 'use_location'
    };
  }
  if (q.includes('complemento')) {
    return {
      text: 'O complemento é opcional. Você pode colocar "Casa", "Apto 12", "Bloco B", "Fundos" ou deixar em branco e seguir em frente.'
    };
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
    return {
      text: 'Envie apenas a frente do RG ou CNH, fora do plástico, em local bem iluminado e sem flash. Quer fazer isso agora por aqui?',
      action: 'upload_document'
    };
  }
  if (
    q.includes('facial') ||
    q.includes('rosto') ||
    q.includes('camera') ||
    q.includes('prova de vida') ||
    q.includes('nao esta passando') ||
    q.includes('virar')
  ) {
    return {
      text: 'Eu faço essa etapa junto com você agora mesmo! Fique em um local bem claro, sem boné ou óculos escuros, e mantenha os olhos abertos ao olhar para frente e girar devagar.',
      action: 'start_liveness'
    };
  }
  if (
    q.includes('autonomo') ||
    q.includes('profissao') ||
    q.includes('nao achei') ||
    q.includes('aposentado') ||
    q.includes('pensionista')
  ) {
    return {
      text: 'Você pode me dizer aqui mesmo qual é a sua profissão (ex.: "Sou autônomo" ou "Sou motorista de aplicativo") que eu já preencho para você conferir!'
    };
  }
  if (
    q.includes('renda') ||
    q.includes('varia') ||
    q.includes('comprovante') ||
    q.includes('holerite') ||
    q.includes('quanto ganho')
  ) {
    return {
      text: 'Informe a média aproximada que você recebe por mês — não precisa enviar holerite aqui. Se quiser, me diga ou fale o valor que eu já preencho no formulário.'
    };
  }
  if (q.includes('aprova') || q.includes('garante') || q.includes('limite') || q.includes('prazo')) {
    return {
      text: 'O envio do cadastro é para análise de crédito e não garante aprovação automática ou limite. Após enviar, seu consultor analisará e dará o retorno.'
    };
  }
  if (q.includes('10%') || q.includes('juros') || q.includes('simulacao') || q.includes('renovacao')) {
    return {
      text: 'Na simulação de 10% ao mês, os juros são calculados sobre o valor solicitado para 30 dias. No vencimento, você pode quitar o total ou pagar apenas os juros para renovar por mais 30 dias.'
    };
  }
  if (q.includes('pix') || q.includes('conta') || q.includes('outra pessoa') || q.includes('titular') || q.includes('poupanca')) {
    return {
      text: 'A chave PIX ou conta bancária (corrente ou poupança) precisa estar obrigatoriamente no seu próprio nome e CPF. Você pode usar CPF, celular, e-mail ou chave aleatória.'
    };
  }
  if (q.includes('salvo') || q.includes('fechar') || q.includes('continuar') || q.includes('depois')) {
    return {
      text: 'Sim! Tudo o que você preenche ou conclui aqui fica salvo automaticamente neste link para você continuar exatamente de onde parou.'
    };
  }
  if (q.includes('ddd') || q.includes('telefone') || q.includes('whatsapp')) {
    return {
      text: 'Informe seu telefone com DDD (ex.: (11) 99999-9999), de preferência com WhatsApp, para facilitar o retorno da análise.'
    };
  }
  if (q.includes('meus dados') || q.includes('preencher')) {
    return {
      text: 'Você pode falar ou escrever seus dados aqui mesmo (ex.: nome, endereço, profissão e renda) que eu preencho os campos automaticamente para você conferir.'
    };
  }

  if (stage === 'document') {
    return {
      text: 'Envie uma foto nítida apenas da frente do RG ou CNH, fora do plástico e sem reflexo. Posso abrir o envio agora para você.',
      action: 'upload_document'
    };
  }
  if (stage === 'liveness') {
    return {
      text: 'Podemos concluir a verificação facial agora mesmo aqui dentro do assistente. Basta estar em um local claro com os olhos abertos.',
      action: 'start_liveness'
    };
  }
  if (stage === 'address') {
    return {
      text: 'Se preferir, toque no botão abaixo para usar a localização do seu aparelho e preencher CEP, rua, bairro, cidade e estado automaticamente.',
      action: 'use_location'
    };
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
