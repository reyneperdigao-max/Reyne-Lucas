export type RegistrationProgressStep =
  | 'waiting'
  | 'accessed'
  | 'basic_data'
  | 'document'
  | 'liveness'
  | 'submitted';

export interface RegistrationLinkProgress {
  currentStep?: RegistrationProgressStep;
  accessedAt?: string;
  basicDataDone?: boolean;
  addressDone?: boolean;
  professionDone?: boolean;
  incomeDone?: boolean;
  pixDone?: boolean;
  documentDone?: boolean;
  livenessDone?: boolean;
  termsAccepted?: boolean;
  submittedAt?: string;
  updatedAt?: string;
  clientLabel?: string;
}

export interface RegistrationLink {
  id: string;
  linkId: string;
  uid: string;
  lenderName: string;
  active: boolean;
  createdAt: string;
  progress?: RegistrationLinkProgress;
}

export interface LivenessEvidence {
  status: 'verified';
  completedAt: string;
  method: 'face_detector_guided' | 'motion_guided';
  steps: ('center' | 'left' | 'right')[];
  frontSnapshot: string;
  leftSnapshot: string;
  rightSnapshot: string;
}

export interface ClientRegistration {
  id: string;
  uid: string;
  linkId: string;
  fullName: string;
  cpf: string;
  email?: string;
  phone: string;
  address: string;
  profession: string;
  monthlyIncome: number;
  requestedAmount: number;
  receivingType: 'PIX' | 'CONTA_BANCARIA';
  pixKeyType?: string;
  pixKey?: string;
  bankName?: string;
  bankAgency?: string;
  bankAccount?: string;
  accountHolder: string;
  receivingDetails: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  approvedAt?: string;
  approvedAmount?: number;
  loanId?: string;
  // Identity verification fields (mandatory for new online submissions)
  idDocumentType?: 'RG' | 'CNH';
  idDocumentFront?: string;
  idDocumentFileName?: string;
  idDocumentUploadedAt?: string;
  idDocumentBack?: string;
  idDocumentBackFileName?: string;
  idDocumentBackUploadedAt?: string;
  livenessStatus?: 'verified';
  livenessCompletedAt?: string;
  livenessMethod?: 'face_detector_guided' | 'motion_guided';
  livenessSteps?: string[];
  livenessFrontSnapshot?: string;
  livenessLeftSnapshot?: string;
  livenessRightSnapshot?: string;
}

export interface IdentityVerificationRecord {
  id: string;
  uid: string;
  registrationId?: string;
  loanId?: string;
  clientName: string;
  clientCpf?: string;
  idDocumentType?: 'RG' | 'CNH';
  idDocumentFront?: string;
  idDocumentFileName?: string;
  idDocumentUploadedAt?: string;
  idDocumentBack?: string;
  idDocumentBackFileName?: string;
  idDocumentBackUploadedAt?: string;
  livenessStatus?: 'verified';
  livenessCompletedAt?: string;
  livenessMethod?: 'face_detector_guided' | 'motion_guided';
  livenessSteps?: string[];
  livenessFrontSnapshot?: string;
  livenessLeftSnapshot?: string;
  livenessRightSnapshot?: string;
  savedAt?: string;
}

export interface RegistrationCloudDraft {
  uid: string;
  linkId: string;
  fullName?: string;
  cpf?: string;
  email?: string;
  phone?: string;
  address?: string;
  profession?: string;
  monthlyIncome?: number;
  requestedAmount?: number;
  receivingType?: 'PIX' | 'CONTA_BANCARIA';
  pixKeyType?: string;
  pixKey?: string;
  bankName?: string;
  accountHolder?: string;
  receivingDetails?: string;
  notes?: string;
  confirmSameHolder?: boolean;
  confirmTerms?: boolean;
  idDocumentType?: 'RG' | 'CNH';
  idDocumentFront?: string;
  idDocumentFileName?: string;
  idDocumentUploadedAt?: string;
  idDocumentBack?: string;
  idDocumentBackFileName?: string;
  idDocumentBackUploadedAt?: string;
  livenessStatus?: 'verified';
  livenessCompletedAt?: string;
  livenessMethod?: 'face_detector_guided' | 'motion_guided';
  livenessSteps?: string[];
  livenessFrontSnapshot?: string;
  livenessLeftSnapshot?: string;
  livenessRightSnapshot?: string;
  updatedAt: string;
}
