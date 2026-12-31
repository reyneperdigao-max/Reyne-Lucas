import { StructuredAddress } from './brFormatters';
import { LivenessEvidence } from '../types/registration';

export interface RegistrationDraftData {
  fullName: string;
  cpf: string;
  email: string;
  phone: string;
  structuredAddress: StructuredAddress;
  profession: string;
  customProfession: string;
  monthlyIncomeStr: string;
  requestedAmountStr: string;
  receivingType: 'PIX' | 'CONTA_BANCARIA';
  pixKeyType: 'CPF' | 'Celular' | 'E-mail' | 'Aleatória';
  pixKeyTypeSelected?: boolean;
  pixKey: string;
  bankName: string;
  bankAgency: string;
  bankAccount: string;
  accountType: 'Corrente' | 'Poupança';
  accountHolder: string;
  confirmSameHolder: boolean;
  paymentRulesAccepted?: boolean;
  confirmTerms: boolean;
  notes: string;
  idDocumentType: 'RG' | 'CNH';
  idDocumentFileName: string;
  idDocumentApproxBytes: number;
  idDocumentUploadedAt: string | null;
  idDocumentBackFileName?: string;
  idDocumentBackApproxBytes?: number;
  idDocumentBackUploadedAt?: string | null;
  updatedAt: string;
}

export interface RegistrationDraftMedia {
  idDocumentFront: string | null;
  idDocumentBack: string | null;
  livenessEvidence: LivenessEvidence | null;
}

const DRAFT_KEY_PREFIX = 'nexus_private_reg_draft_v1_';
const MEDIA_KEY_PREFIX = 'nexus_private_reg_media_v1_';

function isValidLinkKey(linkId: string): boolean {
  return Boolean(linkId && /^[a-zA-Z0-9_-]+$/.test(linkId));
}

export function getDraftStorageKey(linkId: string): string {
  return `${DRAFT_KEY_PREFIX}${linkId}`;
}

export function getMediaStorageKey(linkId: string): string {
  return `${MEDIA_KEY_PREFIX}${linkId}`;
}

export function hasMeaningfulDraft(draft: Partial<RegistrationDraftData> | null | undefined): boolean {
  if (!draft) return false;
  if (draft.fullName?.trim()) return true;
  if (draft.cpf?.replace(/\D/g, '').length) return true;
  if (draft.email?.trim()) return true;
  if (draft.phone?.replace(/\D/g, '').length) return true;
  if (draft.structuredAddress) {
    const a = draft.structuredAddress;
    if (
      a.street?.trim() ||
      a.number?.trim() ||
      a.neighborhood?.trim() ||
      a.city?.trim() ||
      a.cep?.replace(/\D/g, '').length
    ) {
      return true;
    }
  }
  if (draft.profession?.trim() || draft.customProfession?.trim()) return true;
  if (draft.monthlyIncomeStr?.trim() || draft.requestedAmountStr?.trim()) return true;
  if (draft.pixKey?.trim() || draft.bankName?.trim() || draft.bankAccount?.trim()) return true;
  if (draft.notes?.trim()) return true;
  if (draft.confirmTerms || draft.confirmSameHolder) return true;
  if (draft.idDocumentUploadedAt || draft.idDocumentBackUploadedAt) return true;
  return false;
}

export function saveRegistrationDraft(linkId: string, data: RegistrationDraftData): void {
  if (!isValidLinkKey(linkId)) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(getDraftStorageKey(linkId), JSON.stringify(data));
  } catch {
    // Ignore storage quota or private browsing errors without interrupting UX
  }
}

export function loadRegistrationDraft(linkId: string): RegistrationDraftData | null {
  if (!isValidLinkKey(linkId)) return null;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(getDraftStorageKey(linkId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RegistrationDraftData>;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as RegistrationDraftData;
  } catch {
    return null;
  }
}

export function saveRegistrationMedia(linkId: string, media: RegistrationDraftMedia): void {
  if (!isValidLinkKey(linkId)) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const key = getMediaStorageKey(linkId);
    if (!media.idDocumentFront && !media.idDocumentBack && !media.livenessEvidence) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(media));
  } catch {
    // Mobile localStorage quota may reject large base64 strings; text draft remains safe
  }
}

export function loadRegistrationMedia(linkId: string): RegistrationDraftMedia | null {
  if (!isValidLinkKey(linkId)) return null;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(getMediaStorageKey(linkId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RegistrationDraftMedia>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      idDocumentFront:
        typeof parsed.idDocumentFront === 'string' &&
        parsed.idDocumentFront.startsWith('data:image/')
          ? parsed.idDocumentFront
          : null,
      idDocumentBack:
        typeof parsed.idDocumentBack === 'string' &&
        parsed.idDocumentBack.startsWith('data:image/')
          ? parsed.idDocumentBack
          : null,
      livenessEvidence:
        parsed.livenessEvidence &&
        parsed.livenessEvidence.status === 'verified' &&
        parsed.livenessEvidence.frontSnapshot?.startsWith('data:image/jpeg;base64,') &&
        parsed.livenessEvidence.leftSnapshot?.startsWith('data:image/jpeg;base64,') &&
        parsed.livenessEvidence.rightSnapshot?.startsWith('data:image/jpeg;base64,')
          ? parsed.livenessEvidence
          : null
    };
  } catch {
    return null;
  }
}

export function clearRegistrationDraft(linkId: string): void {
  if (!isValidLinkKey(linkId)) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(getDraftStorageKey(linkId));
    window.localStorage.removeItem(getMediaStorageKey(linkId));
  } catch {
    // Ignore storage errors
  }
}
