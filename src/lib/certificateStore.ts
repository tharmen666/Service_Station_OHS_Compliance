import { assessmentQuestions } from '../data/assessmentData';
import {
  AuthorizationGateError,
  getCachedAuthorizationSnapshot,
} from './gear-ato-charter';

export const PASS_MARK = 80; // 80% minimum statutory pass mark (confirmable with client)

export interface IssuedCertificateRecord {
  certificateId: string;
  candidateName: string;
  moduleName: string;
  score: number;
  totalQuestions: number;
  answeredCount: number;
  percentage: number;
  issueDate: string;
  timestamp: string;
  siteName: string;
  verifiedBySupervisor: boolean;
  supervisorName?: string;
  supervisorRegNo?: string;
  verifiedAt?: string;
  parent_auth_hash?: string;
  parent_auth_id?: string;
}

const CERT_STORAGE_KEY = 'forecourt_issued_certificates_v1';
const USED_IDS_STORAGE_KEY = 'forecourt_used_certificate_ids_v1';
const LATEST_QUIZ_ATTEMPT_KEY = 'forecourt_latest_quiz_attempt_v1';

export interface QuizAttemptSnapshot {
  score: number;
  totalQuestions: number;
  answeredCount: number;
  moduleName: string;
  updatedAt: string;
}

function getUsedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(USED_IDS_STORAGE_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch {
    // ignore storage errors
  }
  return new Set<string>();
}

function saveUsedIds(ids: Set<string>): void {
  try {
    localStorage.setItem(USED_IDS_STORAGE_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage errors
  }
}

/**
 * Generates a unique certificate ID per issue: CERT-OHS-<yyyymmdd>-<random>
 * Never reuses an ID across the session or persisted storage.
 */
export function generateUniqueCertificateId(now: Date = new Date()): string {
  const usedIds = getUsedIds();
  const yyyy = now.getFullYear().toString();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const datePart = `${yyyy}${mm}${dd}`;

  let candidateId = '';
  let attempts = 0;
  do {
    const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase() +
      Math.floor(10 + Math.random() * 90).toString();
    candidateId = `CERT-OHS-${datePart}-${randomPart}`;
    attempts++;
  } while (usedIds.has(candidateId) && attempts < 100);

  usedIds.add(candidateId);
  saveUsedIds(usedIds);
  return candidateId;
}

export function getIssuedCertificates(): IssuedCertificateRecord[] {
  try {
    const raw = localStorage.getItem(CERT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function issueAndStoreCertificate(params: {
  candidateName: string;
  moduleName: string;
  score: number;
  totalQuestions: number;
  answeredCount?: number;
  siteName: string;
  parent_auth_hash?: string;
  parent_auth_id?: string;
}): IssuedCertificateRecord | null {
  const denominator = params.totalQuestions > 0 ? params.totalQuestions : assessmentQuestions.length;
  const percentage = Math.round((params.score / denominator) * 100);

  if (percentage < PASS_MARK) {
    return null;
  }

  const cachedSnap = getCachedAuthorizationSnapshot();
  if (!params.parent_auth_hash && cachedSnap && !cachedSnap.verification.valid) {
    throw new AuthorizationGateError(
      cachedSnap.verification.reason ?? 'MISSING',
      'CERTIFICATE_ISSUANCE',
      cachedSnap.verification.active_auth_id
    );
  }
  const parentAuthHash =
    params.parent_auth_hash ??
    (cachedSnap?.verification.valid ? cachedSnap.verification.active_auth_hash || undefined : undefined);
  const parentAuthId =
    params.parent_auth_id ??
    (cachedSnap?.verification.valid ? cachedSnap.verification.active_auth_id || undefined : undefined);

  const now = new Date();
  const record: IssuedCertificateRecord = {
    certificateId: generateUniqueCertificateId(now),
    candidateName: params.candidateName.trim() || 'Forecourt Attendant',
    moduleName: params.moduleName.trim() || 'Basic Forecourt Safety & OHS Awareness Training',
    score: params.score,
    totalQuestions: denominator,
    answeredCount: params.answeredCount ?? denominator,
    percentage,
    issueDate: now.toISOString().split('T')[0],
    timestamp: now.toISOString(),
    siteName: params.siteName,
    verifiedBySupervisor: false,
    ...(parentAuthHash ? { parent_auth_hash: parentAuthHash } : {}),
    ...(parentAuthId ? { parent_auth_id: parentAuthId } : {}),
  };

  const existing = getIssuedCertificates();
  existing.unshift(record);
  try {
    localStorage.setItem(CERT_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // ignore
  }
  return record;
}

export function markCertificateVerified(
  certificateId: string,
  supervisorName: string,
  supervisorRegNo: string,
  atoAnchor?: { parent_auth_hash?: string; parent_auth_id?: string }
): IssuedCertificateRecord | null {
  const cachedSnap = getCachedAuthorizationSnapshot();
  if (!atoAnchor?.parent_auth_hash && cachedSnap && !cachedSnap.verification.valid) {
    throw new AuthorizationGateError(
      cachedSnap.verification.reason ?? 'MISSING',
      'CERTIFICATE_SUPERVISOR_VERIFICATION',
      cachedSnap.verification.active_auth_id
    );
  }
  const certs = getIssuedCertificates();
  const idx = certs.findIndex((c) => c.certificateId === certificateId);
  if (idx === -1) return null;

  const parentAuthHash =
    atoAnchor?.parent_auth_hash ??
    certs[idx].parent_auth_hash ??
    (cachedSnap?.verification.valid ? cachedSnap.verification.active_auth_hash || undefined : undefined);
  const parentAuthId =
    atoAnchor?.parent_auth_id ??
    certs[idx].parent_auth_id ??
    (cachedSnap?.verification.valid ? cachedSnap.verification.active_auth_id || undefined : undefined);

  const updated: IssuedCertificateRecord = {
    ...certs[idx],
    verifiedBySupervisor: true,
    supervisorName: supervisorName.trim(),
    supervisorRegNo: supervisorRegNo.trim(),
    verifiedAt: new Date().toISOString(),
    ...(parentAuthHash ? { parent_auth_hash: parentAuthHash } : {}),
    ...(parentAuthId ? { parent_auth_id: parentAuthId } : {}),
  };
  certs[idx] = updated;
  try {
    localStorage.setItem(CERT_STORAGE_KEY, JSON.stringify(certs));
  } catch {
    // ignore
  }
  return updated;
}

export function saveLatestQuizAttempt(attempt: QuizAttemptSnapshot): void {
  try {
    localStorage.setItem(LATEST_QUIZ_ATTEMPT_KEY, JSON.stringify(attempt));
  } catch {
    // ignore
  }
}

export function getLatestQuizAttempt(): QuizAttemptSnapshot {
  try {
    const raw = localStorage.getItem(LATEST_QUIZ_ATTEMPT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.score === 'number' && typeof parsed.totalQuestions === 'number') {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return {
    score: 0,
    totalQuestions: assessmentQuestions.length,
    answeredCount: 0,
    moduleName: 'Basic Forecourt Safety & OHS Awareness Training (All Topics)',
    updatedAt: new Date().toISOString(),
  };
}

