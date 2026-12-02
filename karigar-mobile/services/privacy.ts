/**
 * Karigar AI Privacy Service
 * - PII redaction (Phone, CNIC, Email)
 * - Content safety filter (Profanity/Explicit)
 * - Prepared for National Finals demo logic
 */

// PII patterns
const PHONE_RE = /(\+92|0|92)?[0-9]{10,11}/g;
const CNIC_RE = /\d{5}-?\d{7}-?\d{1}/g;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// Content safety (Roman Urdu + English + Local terms)
const PROFANITY_LIST = [
  'madarchod', 'behenchod', 'harami', 'kameena', 'kutti', 'bastard',
  'bitch', 'fuck', 'shit', 'ass', 'damn', 'lanti', 'kanjar'
];

export interface PrivacyResult {
  clean: string;
  piiFound: boolean;
  piiTypes: string[];
  blocked: boolean;
  blockReason?: string;
}

/**
 * Masks phone numbers, CNICs, and Emails.
 */
export function redactPII(text: string): PrivacyResult {
  let clean = text;
  const piiTypes: string[] = [];

  if (PHONE_RE.test(text)) {
    clean = clean.replace(PHONE_RE, '[PHONE_REDACTED]');
    piiTypes.push('phone');
  }
  if (CNIC_RE.test(text)) {
    clean = clean.replace(CNIC_RE, '[CNIC_REDACTED]');
    piiTypes.push('cnic');
  }
  if (EMAIL_RE.test(text)) {
    clean = clean.replace(EMAIL_RE, '[EMAIL_REDACTED]');
    piiTypes.push('email');
  }

  return { clean, piiFound: piiTypes.length > 0, piiTypes, blocked: false };
}

/**
 * Checks for inappropriate language.
 */
export function checkContentSafety(text: string): PrivacyResult {
  const lower = text.toLowerCase();
  for (const word of PROFANITY_LIST) {
    if (lower.includes(word)) {
      return {
        clean: text.replace(new RegExp(word, 'gi'), '***'),
        piiFound: false, piiTypes: [],
        blocked: true,
        blockReason: 'Inappropriate content detected. Please keep communication professional.',
      };
    }
  }
  return { clean: text, piiFound: false, piiTypes: [], blocked: false };
}

/**
 * Combined check before sending to backend.
 */
export function sanitizeForLLM(text: string): PrivacyResult {
  const safety = checkContentSafety(text);
  if (safety.blocked) return safety;
  
  const pii = redactPII(safety.clean);
  return pii;
}
