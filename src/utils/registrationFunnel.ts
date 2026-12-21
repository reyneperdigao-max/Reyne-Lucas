import { ClientRegistration, RegistrationLink } from '../types/registration';

export interface FunnelStepDefinition {
  order: number;
  id:
    | 'created'
    | 'accessed'
    | 'address'
    | 'profession'
    | 'income'
    | 'document'
    | 'liveness'
    | 'terms'
    | 'submitted';
  label: string;
}

export const FUNNEL_STEPS: readonly FunnelStepDefinition[] = [
  { order: 1, id: 'created', label: 'Link criado' },
  { order: 2, id: 'accessed', label: 'Abriu o link' },
  { order: 3, id: 'address', label: 'Informou o endereço' },
  { order: 4, id: 'profession', label: 'Informou a profissão' },
  { order: 5, id: 'income', label: 'Informou a renda' },
  { order: 6, id: 'document', label: 'Enviou a documentação' },
  { order: 7, id: 'liveness', label: 'Facial concluída' },
  { order: 8, id: 'terms', label: 'Aceitou o termo' },
  { order: 9, id: 'submitted', label: 'Enviou o cadastro' }
] as const;

export interface EvaluatedLinkFunnel {
  reached: boolean[]; // length 9, index 0 = order 1 ... index 8 = order 9
  completedCount: number; // 1..9
  currentStageOrder: number; // 1..9 (furthest step reached/completed)
  currentStageLabel: string;
  nextStageLabel: string | null;
  progressPercent: number;
  isSubmitted: boolean;
  isAccessed: boolean;
  statusText: 'Concluído' | 'Pausado' | 'Em andamento' | 'Aguardando acesso';
  clientDisplayName: string;
  lastUpdate: string;
}

export function evaluateLinkFunnel(
  link: RegistrationLink,
  linkedSub: ClientRegistration | null
): EvaluatedLinkFunnel {
  const p = link.progress;

  const isSubmitted = Boolean(p?.submittedAt || linkedSub);
  const termsDone = Boolean(p?.termsAccepted || isSubmitted);
  const livenessDone = Boolean(
    p?.livenessDone || linkedSub?.livenessStatus === 'verified' || isSubmitted
  );
  const documentDone = Boolean(
    p?.documentDone || linkedSub?.idDocumentFront || isSubmitted
  );
  const incomeDone = Boolean(
    p?.incomeDone || (linkedSub && linkedSub.monthlyIncome > 0) || isSubmitted
  );
  const professionDone = Boolean(
    p?.professionDone || (linkedSub && linkedSub.profession?.trim()) || isSubmitted
  );
  const addressDone = Boolean(
    p?.addressDone || (linkedSub && linkedSub.address?.trim()) || isSubmitted
  );
  const isAccessed = Boolean(
    p?.accessedAt ||
      p?.basicDataDone ||
      p?.pixDone ||
      p?.clientLabel ||
      addressDone ||
      professionDone ||
      incomeDone ||
      documentDone ||
      livenessDone ||
      termsDone ||
      isSubmitted
  );

  const reached: boolean[] = [
    true, // 1. Link criado
    isAccessed, // 2. Abriu o link
    addressDone, // 3. Informou o endereço
    professionDone, // 4. Informou a profissão
    incomeDone, // 5. Informou a renda
    documentDone, // 6. Enviou a documentação
    livenessDone, // 7. Facial concluída
    termsDone, // 8. Aceitou o termo
    isSubmitted // 9. Enviou o cadastro
  ];

  // Current stage is the highest reached step (1..9)
  let currentStageOrder = 1;
  for (let i = reached.length - 1; i >= 0; i--) {
    if (reached[i]) {
      currentStageOrder = i + 1;
      break;
    }
  }

  const completedCount = reached.filter(Boolean).length;
  const currentStageLabel = FUNNEL_STEPS[currentStageOrder - 1].label;
  const firstIncompleteIdx = reached.findIndex((done) => !done);
  const nextStageLabel =
    firstIncompleteIdx >= 0 ? FUNNEL_STEPS[firstIncompleteIdx].label : null;

  const progressPercent = Math.round((completedCount / FUNNEL_STEPS.length) * 100);

  const statusText: EvaluatedLinkFunnel['statusText'] = isSubmitted
    ? 'Concluído'
    : !link.active
    ? 'Pausado'
    : isAccessed
    ? 'Em andamento'
    : 'Aguardando acesso';

  const clientDisplayName =
    linkedSub?.fullName || p?.clientLabel || 'Aguardando cliente';

  const lastUpdate = p?.updatedAt || linkedSub?.submittedAt || link.createdAt;

  return {
    reached,
    completedCount,
    currentStageOrder,
    currentStageLabel,
    nextStageLabel,
    progressPercent,
    isSubmitted,
    isAccessed,
    statusText,
    clientDisplayName,
    lastUpdate
  };
}

export function isIsoWithinPeriod(iso: string | undefined, periodDays: number): boolean {
  if (!iso) return true;
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return true;
  const cutoffMs = Date.now() - periodDays * 24 * 60 * 60 * 1000;
  return ms >= cutoffMs;
}
