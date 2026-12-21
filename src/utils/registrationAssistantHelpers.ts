import { PROFESSIONS_LIST } from '../data/professions';
import {
  formatBRL,
  formatCEP,
  formatCPF,
  formatBrPhone,
  formatStructuredAddress,
  isValidCPF
} from './brFormatters';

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
  | 'review'
  | 'general';

export type AssistantAction =
  | 'use_location'
  | 'start_liveness'
  | 'upload_document'
  | 'confirm_holder'
  | 'accept_terms';

export interface ExtractedRegistrationFields {
  fullName?: string;
  cpf?: string;
  phone?: string;
  email?: string;
  skipEmail?: boolean;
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
  confirmSameHolder?: boolean;
  confirmTerms?: boolean;
  notes?: string;
}

export interface FormSnapshot {
  fullName: string;
  cpf: string;
  phone: string;
  email: string;
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  profession: string;
  monthlyIncome: number;
  requestedAmount: number;
  receivingType: 'PIX' | 'CONTA_BANCARIA';
  pixKeyType: 'CPF' | 'Celular' | 'E-mail' | 'Aleatória';
  pixKey: string;
  bankName: string;
  bankAgency: string;
  bankAccount: string;
  accountType: 'Corrente' | 'Poupança';
  confirmSameHolder: boolean;
  confirmTerms: boolean;
  documentType: 'RG' | 'CNH';
  documentDone: boolean;
  livenessDone: boolean;
}

export interface PendingStepInfo {
  key: string;
  label: string;
  stage: AssistantStage;
  prompt: string;
  action?: AssistantAction;
}

export interface InspectedProgress {
  activeStage: AssistantStage;
  activeStageLabel: string;
  completedStepsCount: number;
  totalStepsCount: number;
  filledItems: Array<{ key: string; label: string }>;
  missingItems: Array<{ key: string; label: string }>;
  nextPending: PendingStepInfo | null;
  isReadyToSubmit: boolean;
  firstName: string;
  stepFlags: {
    personalDone: boolean;
    addressDone: boolean;
    professionDone: boolean;
    incomeDone: boolean;
    amountDone: boolean;
    receivingDone: boolean;
    documentDone: boolean;
    livenessDone: boolean;
    termsAccepted: boolean;
  };
}

export interface AssistantFormContextPayload {
  activeStage: AssistantStage;
  nextFieldKey: string;
  nextFieldLabel: string;
  filledLabels: string[];
  missingLabels: string[];
  completedStepsCount: number;
  totalStepsCount: number;
  isReadyToSubmit: boolean;
  firstName?: string;
}

export interface StageConfig {
  label: string;
  greeting: string;
  suggestions: string[];
}

export const STAGE_CONFIG: Record<AssistantStage, StageConfig> = {
  personal: {
    label: 'Dados Pessoais',
    greeting: 'Vou ajudar você a preencher seus dados pessoais um de cada vez.',
    suggestions: [
      'Meu telefone precisa ter DDD?',
      'Não tenho e-mail',
      'Meu progresso fica salvo?'
    ]
  },
  address: {
    label: 'Endereço',
    greeting: 'Informe seu CEP que eu busco o endereço automaticamente, ou use sua localização.',
    suggestions: [
      'Não sei meu CEP',
      'Moro sem número',
      'O que colocar em complemento?'
    ]
  },
  profession: {
    label: 'Profissão',
    greeting: 'Me diga ou fale qual é a sua profissão que eu já marco no formulário.',
    suggestions: [
      'Sou autônomo',
      'Sou motorista de aplicativo',
      'Sou aposentado'
    ]
  },
  income: {
    label: 'Renda mensal',
    greeting: 'Informe sua renda mensal aproximada que eu preencho para você conferir.',
    suggestions: [
      'Minha renda varia todo mês',
      'Preciso enviar holerite agora?',
      'Qual valor devo informar?'
    ]
  },
  amount: {
    label: 'Valor solicitado',
    greeting: 'Qual valor de empréstimo você gostaria de solicitar?',
    suggestions: [
      'Como funciona o juros de 10%?',
      'Enviar já aprova o empréstimo?',
      'Posso escolher outro valor?'
    ]
  },
  receiving: {
    label: 'Recebimento (PIX)',
    greeting: 'Informe sua chave PIX (no seu nome) para receber em caso de aprovação.',
    suggestions: [
      'Posso usar meu CPF como PIX?',
      'A conta pode ser de outra pessoa?',
      'Prefiro conta bancária'
    ]
  },
  document: {
    label: 'Documentação',
    greeting: 'Envie apenas a frente do seu RG ou CNH, em local claro e fora do plástico.',
    suggestions: [
      'Como tirar a foto do documento?',
      'Posso enviar RG ou CNH?',
      'A foto saiu com reflexo'
    ]
  },
  liveness: {
    label: 'Verificação facial',
    greeting: 'Faça a verificação facial agora por aqui (frente, esquerda e direita com olhos abertos).',
    suggestions: [
      'A facial não está passando',
      'Por que precisa virar o rosto?',
      'Minha câmera não abriu'
    ]
  },
  terms: {
    label: 'Termo',
    greeting: 'Quase pronto! Confira e aceite o termo da simulação antes da revisão final.',
    suggestions: [
      'O que significa 10% ao mês?',
      'Enviar já aprova o empréstimo?',
      'Meu progresso fica salvo?'
    ]
  },
  review: {
    label: 'Revisão final',
    greeting: 'Todos os dados estão preenchidos! Confira o resumo abaixo antes de enviar.',
    suggestions: [
      'Quero corrigir um dado',
      'Enviar já aprova o empréstimo?',
      'Como funciona o juros de 10%?'
    ]
  },
  general: {
    label: 'Cadastro',
    greeting: 'Estou acompanhando seu cadastro em tempo real. Vamos preencher o próximo item?',
    suggestions: [
      'O que falta preencher?',
      'Como tirar a foto do documento?',
      'Não sei meu CEP'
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

export function isValidEmailFormat(email: string): boolean {
  const clean = email.trim();
  if (!clean) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function isValidFullName(name: string): boolean {
  const clean = name.trim().replace(/\s+/g, ' ');
  return clean.length >= 5 && clean.includes(' ');
}

export function extractFirstName(fullName: string): string {
  const clean = fullName.trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  const first = clean.split(' ')[0];
  if (!first || first.length < 2) return '';
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

/**
 * Inspects the live form state field by field in the exact required registration order.
 * Never asks for a field that is already validly filled!
 */
export function inspectRegistrationProgress(
  snapshot: FormSnapshot,
  skippedEmail = false
): InspectedProgress {
  const fullNameOk = isValidFullName(snapshot.fullName);
  const cpfOk = isValidCPF(snapshot.cpf);
  const phoneOk = snapshot.phone.replace(/\D/g, '').length >= 10;
  const emailFilled = isValidEmailFormat(snapshot.email);
  const emailOk = emailFilled || skippedEmail;

  const cepDigits = snapshot.cep.replace(/\D/g, '');
  const streetOk = snapshot.street.trim().length > 0;
  const numberOk = snapshot.number.trim().length > 0;
  const neighborhoodOk = snapshot.neighborhood.trim().length > 0;
  const cityOk = snapshot.city.trim().length > 0;
  const stateOk = snapshot.state.trim().length >= 2;
  const baseAddressOk = streetOk && neighborhoodOk && cityOk && stateOk;
  const addressOk = baseAddressOk && numberOk;

  const professionOk = snapshot.profession.trim().length > 0;
  const incomeOk = snapshot.monthlyIncome > 0;
  const amountOk = snapshot.requestedAmount > 0;

  const pixOk =
    snapshot.receivingType === 'PIX'
      ? snapshot.pixKey.trim().length >= 3
      : snapshot.bankName.trim().length >= 2 &&
        snapshot.bankAgency.trim().length >= 2 &&
        snapshot.bankAccount.trim().length >= 3;
  const receivingDone = pixOk && snapshot.confirmSameHolder;

  const documentDone = Boolean(snapshot.documentDone);
  const livenessDone = Boolean(snapshot.livenessDone);
  const termsAccepted = Boolean(snapshot.confirmTerms);

  const personalDone = fullNameOk && cpfOk && phoneOk;

  const filledItems: Array<{ key: string; label: string }> = [];
  const missingItems: Array<{ key: string; label: string }> = [];

  const register = (key: string, label: string, done: boolean) => {
    if (done) filledItems.push({ key, label });
    else missingItems.push({ key, label });
  };

  register('fullName', 'Nome completo', fullNameOk);
  register('cpf', 'CPF', cpfOk);
  register('phone', 'Telefone/WhatsApp', phoneOk);
  if (emailFilled) {
    filledItems.push({ key: 'email', label: 'E-mail' });
  } else if (!skippedEmail) {
    missingItems.push({ key: 'email', label: 'E-mail' });
  }

  register('street', 'Rua/Endereço', baseAddressOk);
  register('number', 'Número do endereço', numberOk);
  register('profession', 'Profissão', professionOk);
  register('monthlyIncome', 'Renda mensal', incomeOk);
  register('requestedAmount', 'Valor solicitado', amountOk);
  register('receiving', snapshot.receivingType === 'PIX' ? 'Chave PIX' : 'Conta bancária', pixOk);
  register('confirmSameHolder', 'Confirmação de titularidade', snapshot.confirmSameHolder);
  register('document', `Documento (${snapshot.documentType})`, documentDone);
  register('liveness', 'Verificação facial', livenessDone);
  register('confirmTerms', 'Aceite do termo', termsAccepted);

  // Ordered strictly according to the 7-step flow, asking ONE item at a time
  let nextPending: PendingStepInfo | null = null;

  if (!fullNameOk) {
    nextPending = {
      key: 'fullName',
      label: 'Nome completo',
      stage: 'personal',
      prompt: 'Para começar, qual é o seu nome completo (nome e sobrenome)?'
    };
  } else if (!cpfOk) {
    nextPending = {
      key: 'cpf',
      label: 'CPF',
      stage: 'personal',
      prompt: 'Agora me informe o número do seu CPF.'
    };
  } else if (!phoneOk) {
    nextPending = {
      key: 'phone',
      label: 'Telefone/WhatsApp',
      stage: 'personal',
      prompt: 'Qual é o seu número de telefone ou WhatsApp com DDD?'
    };
  } else if (!emailOk) {
    nextPending = {
      key: 'email',
      label: 'E-mail',
      stage: 'personal',
      prompt: 'Qual é o seu e-mail? (Se não tiver e-mail, pode dizer "não tenho".)'
    };
  } else if (!baseAddressOk) {
    if (cepDigits.length === 8) {
      nextPending = {
        key: 'street',
        label: 'Endereço completo',
        stage: 'address',
        prompt:
          'Já tenho seu CEP, mas falta completar rua, bairro e cidade. Pode me dizer esses dados ou tocar em Usar minha localização?',
        action: 'use_location'
      };
    } else {
      nextPending = {
        key: 'cep',
        label: 'CEP e endereço',
        stage: 'address',
        prompt:
          'Qual é o seu CEP? Se não souber, toque em Usar minha localização ou me diga sua rua, bairro e cidade.',
        action: 'use_location'
      };
    }
  } else if (!numberOk) {
    nextPending = {
      key: 'number',
      label: 'Número do endereço',
      stage: 'address',
      prompt:
        'Qual é o número da sua casa ou apartamento? (Se não tiver número, diga S/N — e pode incluir o complemento se houver.)'
    };
  } else if (!professionOk) {
    nextPending = {
      key: 'profession',
      label: 'Profissão',
      stage: 'profession',
      prompt: 'Qual é a sua profissão? (Ex.: autônomo, motorista, aposentado, CLT...)'
    };
  } else if (!incomeOk) {
    nextPending = {
      key: 'monthlyIncome',
      label: 'Renda mensal',
      stage: 'income',
      prompt: 'Qual é a sua renda mensal aproximada?'
    };
  } else if (!amountOk) {
    nextPending = {
      key: 'requestedAmount',
      label: 'Valor solicitado',
      stage: 'amount',
      prompt: 'Qual valor de empréstimo você gostaria de solicitar?'
    };
  } else if (!pixOk) {
    nextPending =
      snapshot.receivingType === 'PIX'
        ? {
            key: 'pixKey',
            label: 'Chave PIX',
            stage: 'receiving',
            prompt:
              'Qual chave PIX você prefere para receber? (CPF, celular, e-mail ou chave aleatória, no seu próprio nome.)'
          }
        : {
            key: 'bankDetails',
            label: 'Dados bancários',
            stage: 'receiving',
            prompt:
              'Informe o banco, agência e conta (corrente ou poupança) no seu próprio nome para recebimento.'
          };
  } else if (!snapshot.confirmSameHolder) {
    nextPending = {
      key: 'confirmSameHolder',
      label: 'Titularidade da conta/PIX',
      stage: 'receiving',
      prompt:
        'Você confirma que essa chave PIX ou conta bancária está no seu próprio nome e CPF?',
      action: 'confirm_holder'
    };
  } else if (!documentDone) {
    nextPending = {
      key: 'document',
      label: 'Documentação',
      stage: 'document',
      prompt:
        'Agora precisamos apenas da foto da frente do seu RG ou CNH, fora do plástico e em local bem iluminado.',
      action: 'upload_document'
    };
  } else if (!livenessDone) {
    nextPending = {
      key: 'liveness',
      label: 'Verificação facial',
      stage: 'liveness',
      prompt:
        'Agora vamos fazer a verificação facial rapidinho aqui dentro: frente, esquerda e direita com os olhos abertos.',
      action: 'start_liveness'
    };
  } else if (!termsAccepted) {
    nextPending = {
      key: 'confirmTerms',
      label: 'Aceite do termo',
      stage: 'terms',
      prompt:
        'Falta apenas aceitar o termo da simulação (juros de 10% ao mês e regras de pagamento). Toque no botão abaixo se estiver de acordo.',
      action: 'accept_terms'
    };
  }

  const isReadyToSubmit = nextPending === null;
  const activeStage: AssistantStage = isReadyToSubmit ? 'review' : nextPending.stage;
  const activeStageLabel = STAGE_CONFIG[activeStage].label;

  // 7 main milestones aligned with the user's exact flow
  const totalStepsCount = 7;
  const completedStepsCount =
    (personalDone ? 1 : 0) +
    (addressOk ? 1 : 0) +
    (professionOk && incomeOk ? 1 : 0) +
    (amountOk && receivingDone ? 1 : 0) +
    (documentDone ? 1 : 0) +
    (livenessDone ? 1 : 0) +
    (termsAccepted ? 1 : 0);

  return {
    activeStage,
    activeStageLabel,
    completedStepsCount,
    totalStepsCount,
    filledItems,
    missingItems,
    nextPending,
    isReadyToSubmit,
    firstName: extractFirstName(snapshot.fullName),
    stepFlags: {
      personalDone,
      addressDone: addressOk,
      professionDone: professionOk,
      incomeDone: incomeOk,
      amountDone: amountOk,
      receivingDone,
      documentDone,
      livenessDone,
      termsAccepted
    }
  };
}

export function buildAssistantFormContext(
  snapshot: FormSnapshot,
  skippedEmail = false
): AssistantFormContextPayload {
  const inspected = inspectRegistrationProgress(snapshot, skippedEmail);
  return {
    activeStage: inspected.activeStage,
    nextFieldKey: inspected.nextPending?.key || 'review',
    nextFieldLabel: inspected.nextPending?.label || 'Revisão final',
    filledLabels: inspected.filledItems.map((i) => i.label),
    missingLabels: inspected.missingItems.map((i) => i.label),
    completedStepsCount: inspected.completedStepsCount,
    totalStepsCount: inspected.totalStepsCount,
    isReadyToSubmit: inspected.isReadyToSubmit,
    firstName: inspected.firstName || undefined
  };
}

export function formatWelcomeMessage(inspected: InspectedProgress): string {
  const greetingPrefix = inspected.firstName ? `Olá, ${inspected.firstName}!` : 'Olá!';

  if (inspected.isReadyToSubmit) {
    return `${greetingPrefix} Vi que todas as informações e etapas obrigatórias já estão preenchidas. Está tudo certo com as suas informações ou deseja corrigir algum dado antes de enviar?`;
  }

  const hasAnyProgress = inspected.filledItems.length > 0;
  const nextPrompt = inspected.nextPending?.prompt || 'Vamos continuar seu cadastro?';

  if (!hasAnyProgress) {
    return `${greetingPrefix} Sou seu assistente de cadastro e vou preencher tudo junto com você, um passo de cada vez. ${nextPrompt}`;
  }

  // Acknowledge up to 3 already-filled items so the client knows we really read the form!
  const ackList = inspected.filledItems
    .slice(0, 3)
    .map((item) => item.label.toLowerCase())
    .join(', ');

  return `${greetingPrefix} Vi que você já preencheu ${ackList}. Vamos continuar de onde parou: ${nextPrompt}`;
}

export function formatFinalReviewSummary(
  snapshot: FormSnapshot
): Array<{ label: string; value: string }> {
  const items: Array<{ label: string; value: string }> = [];
  if (snapshot.fullName.trim()) items.push({ label: 'Nome', value: snapshot.fullName.trim() });
  if (snapshot.cpf.trim()) items.push({ label: 'CPF', value: formatCPF(snapshot.cpf) });
  if (snapshot.phone.trim()) items.push({ label: 'WhatsApp', value: formatBrPhone(snapshot.phone) });
  if (snapshot.email.trim()) items.push({ label: 'E-mail', value: snapshot.email.trim().toLowerCase() });

  const formattedAddress = formatStructuredAddress({
    cep: snapshot.cep,
    street: snapshot.street,
    number: snapshot.number,
    complement: snapshot.complement,
    neighborhood: snapshot.neighborhood,
    city: snapshot.city,
    state: snapshot.state
  });
  if (formattedAddress) items.push({ label: 'Endereço', value: formattedAddress });

  if (snapshot.profession.trim()) items.push({ label: 'Profissão', value: snapshot.profession.trim() });
  if (snapshot.monthlyIncome > 0) {
    items.push({ label: 'Renda mensal', value: formatBRL(snapshot.monthlyIncome) });
  }
  if (snapshot.requestedAmount > 0) {
    items.push({ label: 'Valor solicitado', value: formatBRL(snapshot.requestedAmount) });
  }

  if (snapshot.receivingType === 'PIX' && snapshot.pixKey.trim()) {
    items.push({
      label: `Recebimento (PIX ${snapshot.pixKeyType})`,
      value: snapshot.pixKey.trim()
    });
  } else if (snapshot.bankName.trim()) {
    items.push({
      label: `Conta ${snapshot.accountType}`,
      value: `${snapshot.bankName.trim()} | Ag ${snapshot.bankAgency.trim()} | C/C ${snapshot.bankAccount.trim()}`
    });
  }

  items.push({
    label: `Documento (${snapshot.documentType})`,
    value: snapshot.documentDone ? 'Recebido' : 'Pendente'
  });
  items.push({
    label: 'Prova de vida',
    value: snapshot.livenessDone ? 'Concluída' : 'Pendente'
  });
  items.push({
    label: 'Termo (10% a.m.)',
    value: snapshot.confirmTerms ? 'Aceito' : 'Pendente'
  });

  return items;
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

export interface GuidedFallbackResult {
  text: string;
  action?: AssistantAction;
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
 * State-aware fallback used ONLY when the server AI endpoint is unreachable.
 * Still respects what is already filled and always guides to the next pending item.
 */
export function getGuidedFallbackResponse(
  question: string,
  inspected: InspectedProgress
): GuidedFallbackResult {
  const q = normalizeText(question);
  const next = inspected.nextPending;

  if (q.includes('o que falta') || q.includes('onde parei') || q.includes('proximo')) {
    if (inspected.isReadyToSubmit) {
      return {
        text: 'Tudo já está preenchido! Está tudo certo com as suas informações ou deseja corrigir algum dado antes de enviar?'
      };
    }
    return {
      text: `Você já concluiu ${inspected.completedStepsCount} de ${inspected.totalStepsCount} etapas. ${next?.prompt || ''}`,
      action: next?.action
    };
  }
  if (
    q.includes('cep') ||
    q.includes('localizacao') ||
    q.includes('nao sei meu endereco') ||
    q.includes('nao sei o endereco')
  ) {
    return {
      text: 'Sem problema! Toque em Usar minha localização para eu buscar seu CEP, rua, bairro, cidade e estado automaticamente. Se não funcionar, me diga sua rua, bairro e cidade.',
      action: 'use_location'
    };
  }
  if (q.includes('sem numero') || q.includes('nao tem numero') || q.includes('nao tenho numero')) {
    return {
      text: 'Se sua casa não tem número, escreva S/N no número e complete o complemento se houver.'
    };
  }
  if (q.includes('complemento')) {
    return {
      text: 'O complemento é opcional. Você pode colocar "Casa", "Apto 12", "Bloco B" ou deixar em branco.'
    };
  }
  if (
    q.includes('foto') ||
    q.includes('documento') ||
    q.includes('rg') ||
    q.includes('cnh') ||
    q.includes('escura') ||
    q.includes('reflexo')
  ) {
    return {
      text: 'Envie apenas a frente do RG ou CNH, fora do plástico, em local bem iluminado e sem flash. Quer enviar agora por aqui?',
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
      text: 'Vamos fazer a verificação facial agora por aqui! Fique em local bem claro, sem óculos escuros ou boné, e mantenha os olhos abertos olhando frente, esquerda e direita.',
      action: 'start_liveness'
    };
  }
  if (q.includes('aprova') || q.includes('garante') || q.includes('limite')) {
    return {
      text: 'O envio do cadastro serve para análise e não garante aprovação automática ou limite. Após enviar, seu consultor analisará e dará o retorno.'
    };
  }
  if (q.includes('10%') || q.includes('juros') || q.includes('simulacao')) {
    return {
      text: 'Na simulação de 10% ao mês, os juros são calculados sobre o valor solicitado para 30 dias. No vencimento, você pode quitar o total ou renovar pagando apenas os juros.'
    };
  }
  if (q.includes('pix') || q.includes('conta') || q.includes('outra pessoa') || q.includes('titular')) {
    return {
      text: 'A chave PIX ou conta bancária precisa estar obrigatoriamente no seu próprio nome e CPF.'
    };
  }
  if (q.includes('salvo') || q.includes('fechar') || q.includes('depois')) {
    return {
      text: 'Sim! Tudo o que você preenche fica salvo automaticamente neste link para você continuar exatamente de onde parou.'
    };
  }
  if (q.includes('ddd') || q.includes('telefone') || q.includes('whatsapp')) {
    return {
      text: 'Informe seu telefone com DDD (ex.: (11) 99999-9999), de preferência com WhatsApp.'
    };
  }

  if (inspected.isReadyToSubmit) {
    return {
      text: 'Tudo pronto! Está tudo certo com as suas informações ou deseja corrigir algum dado antes de enviar?'
    };
  }

  return {
    text: next?.prompt || 'Pode me informar o próximo dado por texto ou áudio que eu preencho para você.',
    action: next?.action
  };
}

export function formatFilledFieldsSummary(
  fields: ExtractedRegistrationFields
): Array<{ label: string; value: string }> {
  const items: Array<{ label: string; value: string }> = [];
  if (fields.fullName) items.push({ label: 'Nome', value: fields.fullName });
  if (fields.cpf) items.push({ label: 'CPF', value: formatCPF(fields.cpf) });
  if (fields.phone) items.push({ label: 'WhatsApp', value: formatBrPhone(fields.phone) });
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
  if (fields.confirmSameHolder === true) {
    items.push({ label: 'Titularidade', value: 'Confirmada no próprio nome' });
  }
  if (fields.confirmTerms === true) {
    items.push({ label: 'Termo', value: 'Aceito' });
  }
  if (fields.notes) items.push({ label: 'Observações', value: fields.notes });
  return items;
}

function parseLooseBRLNumber(text: string): number | undefined {
  const cleaned = text
    .replace(/r\$\s*/gi, '')
    .replace(/\s+/g, '')
    .trim();
  if (!cleaned) return undefined;

  let normalized = cleaned;
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (normalized.includes(',')) {
    normalized = normalized.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '');
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1_000_000) return undefined;
  return Math.round(parsed * 100) / 100;
}

/**
 * Deterministic local text extractor used as seamless safety net when the API
 * cannot be reached — guarantees the client never gets stuck while typing data.
 */
export function extractFieldsLocally(
  rawText: string,
  inspected: InspectedProgress
): ExtractedRegistrationFields | undefined {
  const text = rawText.trim();
  if (!text) return undefined;
  const norm = normalizeText(text);
  const out: ExtractedRegistrationFields = {};
  const nextKey = inspected.nextPending?.key || '';

  // Skip email intent
  if (
    norm.includes('nao tenho email') ||
    norm.includes('nao tenho e-mail') ||
    norm.includes('sem email') ||
    norm.includes('sem e-mail') ||
    norm.includes('pular email') ||
    norm.includes('pular e-mail') ||
    (nextKey === 'email' && (norm === 'nao tenho' || norm === 'nao' || norm === 'pular'))
  ) {
    out.skipEmail = true;
  }

  // Confirm same holder intent
  if (
    nextKey === 'confirmSameHolder' &&
    (norm.startsWith('sim') || norm.includes('meu nome') || norm.includes('e minha') || norm.includes('confirmo'))
  ) {
    out.confirmSameHolder = true;
  }

  // Accept terms intent
  if (
    nextKey === 'confirmTerms' &&
    (norm.startsWith('sim') || norm.includes('aceito') || norm.includes('concordo') || norm.includes('de acordo'))
  ) {
    out.confirmTerms = true;
  }

  // Email
  const emailMatch = text.match(/[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+/);
  if (emailMatch) {
    out.email = emailMatch[0].toLowerCase().trim();
  }

  // CEP (8 digits formatted or plain)
  const cepMatch = text.match(/\b(\d{5})[-\s]?(\d{3})\b/);
  if (cepMatch) {
    out.cep = `${cepMatch[1]}${cepMatch[2]}`;
  }

  // CPF (11 digits formatted or plain)
  const cpfFormatted = text.match(/\b(\d{3})\.?(\d{3})\.?(\d{3})-?(\d{2})\b/);
  if (cpfFormatted) {
    const digits = `${cpfFormatted[1]}${cpfFormatted[2]}${cpfFormatted[3]}${cpfFormatted[4]}`;
    if (isValidCPF(digits)) {
      out.cpf = digits;
    }
  }

  // Phone / WhatsApp (10-11 digits, excluding matched CPF digits)
  const phoneMatch = text.match(/(?:\+?55\s?)?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/);
  if (phoneMatch) {
    const digits = phoneMatch[0].replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    if (digits.length >= 10 && digits.length <= 11 && digits !== out.cpf) {
      out.phone = digits;
    }
  }

  // Address number when on number step
  if (nextKey === 'number' && !out.cep) {
    if (norm.includes('sem numero') || norm === 's/n' || norm === 'sn') {
      out.number = 'S/N';
    } else {
      const numMatch = text.match(/\b(\d+[A-Za-z]?)\b/);
      if (numMatch) {
        out.number = numMatch[1];
        const remainder = text.replace(numMatch[0], '').replace(/^(numero|n[º°]?|casa|apto|complemento)\s*/i, '').trim();
        if (remainder && remainder.length <= 40 && !remainder.includes('?')) {
          out.complement = remainder;
        }
      }
    }
  }

  // Contextual single-field capture
  if (nextKey === 'fullName' && !text.includes('?') && !/\d/.test(text)) {
    const cleanedName = text.replace(/^(meu nome [eé]|me chamo|sou o|sou a|nome:?)\s+/i, '').trim();
    if (isValidFullName(cleanedName)) {
      out.fullName = cleanedName;
    }
  }

  if (nextKey === 'profession' && !text.includes('?')) {
    const cleanedProf = text.replace(/^(sou|trabalho como|trabalho de|minha profiss[aã]o [eé]|profiss[aã]o:?)\s+/i, '').trim();
    if (cleanedProf.length >= 3 && cleanedProf.length <= 60) {
      out.profession = cleanedProf;
    }
  }

  if ((nextKey === 'monthlyIncome' || nextKey === 'requestedAmount') && !text.includes('?')) {
    const numToken = text.match(/(?:r\$\s*)?[\d.,]+/i);
    if (numToken) {
      const value = parseLooseBRLNumber(numToken[0]);
      if (value !== undefined) {
        if (nextKey === 'monthlyIncome') out.monthlyIncome = value;
        else out.requestedAmount = value;
      }
    }
  }

  if (nextKey === 'pixKey' && !text.includes('?') && text.length >= 3) {
    if (out.email) {
      out.pixKeyType = 'E-mail';
      out.pixKey = out.email;
    } else if (out.cpf) {
      out.pixKeyType = 'CPF';
      out.pixKey = formatCPF(out.cpf);
    } else if (out.phone) {
      out.pixKeyType = 'Celular';
      out.pixKey = formatBrPhone(out.phone);
    } else if (!norm.includes('pix')) {
      out.pixKeyType = 'Aleatória';
      out.pixKey = text.slice(0, 120);
    }
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

