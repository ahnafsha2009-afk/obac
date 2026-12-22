export type NafRegStatus = 'pending' | 'verified' | 'rejected';
export type NafMailStatus = 'not_sent' | 'sent' | 'mail_pending' | 'failed';
export type NafScannerPassStatus = 'active' | 'used' | 'revoked' | 'expired';

export type NafSegmentCategory = 'indoor' | 'outdoor';

export interface NafSegmentItem {
  slug: string;
  name: string;
  category: NafSegmentCategory;
  fee: number;
  seatLimit?: number;
  needsFileUpload: boolean;
  description?: string;
}

export interface NafFormFieldConfig {
  phoneRequired: boolean;
  instituteEnabled: boolean;
  instituteRequired: boolean;
  classEnabled: boolean;
  classRequired: boolean;
}

export interface NafEventConfig {
  editionLabel: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  venueLabel: string;
  countdownTargetIso: string;
  description: string;
  day1Label: string;
  day2Label: string;
  segments: string[];
  segmentItems: NafSegmentItem[];
  goodiesList: string[];
  formFields: NafFormFieldConfig;
  sheetSpreadsheetId: string;
  sheetTabName: string;
  emailSubject: string;
  emailIntro: string;
  ticketNote?: string;
  payment: {
    bkashNumber: string;
    nagadNumber: string;
    note: string;
  };
  registrationOpen: boolean;
  updatedAt?: string;
}

export interface NafGoodieRecord {
  givenAt: string;
  givenBy: string;
}

export interface NafRegistration {
  id: string;
  regId: string;
  ticketId: string;
  participantUid?: string;
  name: string;
  email: string;
  phone: string;
  institute: string;
  className: string;
  segment: string;
  segmentSlug?: string;
  segmentCategory?: NafSegmentCategory;
  fee?: number;
  paymentMethod?: 'bkash' | 'nagad' | 'free';
  senderNumber?: string;
  transactionId?: string;
  amountPaid?: number;
  rejectionReason?: string;
  fileUrl?: string;
  fileName?: string;
  fileSizeBytes?: number;
  fileSource?: 'upload' | 'drive_link' | 'none';
  driveSynced?: boolean;
  needsFileUpload?: boolean;
  status: NafRegStatus;
  createdAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
  mailStatus: NafMailStatus;
  mailSentAt?: string;
  mailError?: string;
  mailCount: number;
  day1EnteredAt?: string;
  day1ScannedBy?: string;
  day2EnteredAt?: string;
  day2ScannedBy?: string;
  goodies: Record<string, NafGoodieRecord>;
  sheetRowSyncedAt?: string;
  isTestData?: boolean;
}

export interface NafTicketSegmentSummary {
  name: string;
  slug: string;
  category: NafSegmentCategory;
  fee: number;
  regId: string;
}

export interface NafParticipantTicket {
  ticketId: string;
  qrSecret: string;
  ownerUid?: string;
  ownerEmailNorm: string;
  name: string;
  email: string;
  institute: string;
  className: string;
  createdAt: string;
  updatedAt: string;
  day1EnteredAt?: string;
  day1ScannedBy?: string;
  day2EnteredAt?: string;
  day2ScannedBy?: string;
  goodies: Record<string, NafGoodieRecord>;
}

export interface NafScannerPassPublic {
  id: string;
  label: string;
  status: NafScannerPassStatus;
  createdAt: string;
  expiresAt: string;
  usedAt?: string;
  revokedAt?: string;
  activeSession: boolean;
  sessionExpiresAt?: string;
  deviceLabel?: string;
  lastSeenAt?: string;
}

export interface NafAuditLog {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  ticketId?: string;
  detail: string;
}

export interface NafPublicTicket {
  ticketId: string;
  qrPayload: string;
  name: string;
  institute: string;
  className: string;
  segment: string;
  segmentCategory?: NafSegmentCategory;
  fee?: number;
  verifiedSegments: NafTicketSegmentSummary[];
  dateLabel: string;
  venueLabel: string;
  editionLabel: string;
  title: string;
  verifiedAt?: string;
  day1EnteredAt?: string;
  day2EnteredAt?: string;
}

export interface NafMyRegistrationsResponse {
  config: {
    editionLabel: string;
    title: string;
    dateLabel: string;
    venueLabel: string;
    day1Label: string;
    day2Label: string;
    payment?: {
      bkashNumber: string;
      nagadNumber: string;
      note: string;
    };
  };
  registrations: Array<
    Omit<NafRegistration, 'email'> & { email: string }
  >;
  ticket: NafPublicTicket | null;
}

export interface NafScannerLookupResult {
  valid: boolean;
  fakeWarning?: boolean;
  message?: string;
  ticketId?: string;
  name?: string;
  institute?: string;
  className?: string;
  segment?: string;
  segmentCategory?: NafSegmentCategory;
  fee?: number;
  verifiedSegments?: NafTicketSegmentSummary[];
  status?: NafRegStatus;
  day1Label?: string;
  day2Label?: string;
  day1EnteredAt?: string;
  day1ScannedBy?: string;
  day2EnteredAt?: string;
  day2ScannedBy?: string;
  goodiesList?: string[];
  goodies?: Record<string, NafGoodieRecord>;
}

export interface NafAdminOverview {
  config: NafEventConfig;
  registrations: NafRegistration[];
  segmentCounts: Record<string, { total: number; pending: number; verified: number; rejected: number }>;
  paymentTotals?: {
    perSegment: Record<
      string,
      {
        slug: string;
        name: string;
        verifiedCount: number;
        verifiedAmount: number;
        pendingCount: number;
        rejectedCount: number;
      }
    >;
    grandTotalVerified: number;
    totalVerifiedCount: number;
  };
  counts: {
    total: number;
    pending: number;
    verified: number;
    rejected: number;
    uniqueParticipants: number;
    unifiedTickets: number;
    mailSent: number;
    mailPending: number;
    mailFailed: number;
    day1Entered: number;
    day2Entered: number;
  };
  scannerPasses: NafScannerPassPublic[];
  auditLogs: NafAuditLog[];
  integrations: {
    appsScriptConfigured: boolean;
    webhookSecretConfigured: boolean;
  };
}
