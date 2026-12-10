export type UndoActionType =
  | 'registration_approved'
  | 'registration_rejected'
  | 'registration_deleted'
  | 'loan_created'
  | 'loan_updated'
  | 'loan_activated'
  | 'loan_deleted'
  | 'loans_deleted_batch'
  | 'payment_received'
  | 'loan_transferred'
  | 'client_updated'
  | 'closure_created'
  | 'closure_reset'
  | 'profile_updated'
  | 'settings_updated';

export interface UndoLoanSnapshot {
  id: string;
  data: Record<string, unknown>;
}

export interface UndoActionSnapshot {
  id: string;
  data: Record<string, unknown>;
}

export interface UndoPayload {
  registrationId?: string;
  prevRegStatus?: 'pending' | 'approved' | 'rejected';
  prevRegApprovedAt?: string | null;
  prevRegApprovedAmount?: number | null;
  prevRegLoanId?: string | null;
  restoredRegistration?: Record<string, unknown>;
  createdLoanId?: string;
  createdActionId?: string;
  targetLoanId?: string;
  prevLoans?: UndoLoanSnapshot[];
  restoredActions?: UndoActionSnapshot[];
  prevLastClosureDate?: string | null;
  closureId?: string;
  closureWasNew?: boolean;
  prevClosureDoc?: Record<string, unknown> | null;
  prevProfile?: Record<string, unknown>;
  prevSettings?: Record<string, unknown>;
}

export interface UndoEntry {
  id: string;
  uid: string;
  actionType: UndoActionType;
  title: string;
  description: string;
  clientName: string;
  createdAt?: unknown;
  createdAtIso: string;
  reverted: boolean;
  revertedAt: string | null;
  payload: UndoPayload;
}
