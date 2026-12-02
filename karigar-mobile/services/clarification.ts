/** Detect missing fields for follow-up questions */

const LOCATION_RE = /\b([A-Z]-?\d+(?:\/\d+)?|islamabad|rawalpindi|lahore|karachi|peshawar|faisalabad|multan|quetta|sialkot|near me|mere paas|karsaz|gulshan|johar|dha|saddar|clifton|malir|nazimabad|bahria)\b/i;
const BUDGET_RE = /(?:budget|rs\.?|rupees?|₨|paisa|paisay)\s*:?\s*(\d+)/i;
const TIME_RE = /(?:asap|urgent|abhi|shaam|subah|dopahar|evening|morning|tomorrow|kal|aaj|baje|\d{1,2}\s*(?:am|pm)|jaldi|today|tonight)/i;
const SUBJECT_RE = /(?:math|english|physics|chemistry|biology|o\s*level|a\s*level|matric|inter|urdu|science|subject|maths|history|islamiat)/i;

// FIX: problem keywords for repair services — correctly covers AC, electrical, plumbing
// but NOT generic repair words that would fire for carpenter/painter
const REPAIR_PROBLEM_RE = /\b(leak|clog|drain|cool|cooling|gas|thand|thanda|garam|no power|short circuit|tripp|wiring|ups|fridge|heater|engine|start|overheat|battery|band|kharab|nahi chal|nahi kar raha)\b/i;

export interface MissingFields {
  subject: boolean;
  budget: boolean;
  location: boolean;
  time: boolean;
  units: boolean;
  hours: boolean;
  problem: boolean; // only for VisitQuote services where problem description helps quote
}

export type ClarificationStep =
  | 'service'
  | 'subject'
  | 'problem'
  | 'units'
  | 'hours'
  | 'package'
  | 'location'
  | 'budget'
  | 'time'
  | null;

// Visit+Quote services that benefit from a problem description
const VISIT_QUOTE_SERVICES = new Set([
  'AC_repair', 'ac_repair', 'plumbing', 'electrical', 'mechanic',
]);

// Services where asking "what's the problem category" makes NO sense
const NON_PROBLEM_SERVICES = new Set([
  'carpenter', 'painter', 'tutoring', 'home_cleaning', 'beautician',
  'driver', 'security', 'gardener', 'tailor', 'freelancer', 'cook',
]);

export function detectMissingFields(
  message: string,
  serviceType?: string,
  history: Array<{ role: 'user' | 'ai'; content: string }> = []
): MissingFields {
  const fullContext = history
    .filter((m) => m.role === 'user')
    .map((m) => m.content)
    .join(' ') + ' ' + message;

  const st = (serviceType || '').toLowerCase();
  const isTutoring = st === 'tutoring';

  // Only ask "what is the problem?" for AC/plumbing/electrical/mechanic
  // Never ask this for carpenter, painter, etc.
  const isVisitQuoteService = VISIT_QUOTE_SERVICES.has(st) || VISIT_QUOTE_SERVICES.has(serviceType || '');
  const isNonProblemService = NON_PROBLEM_SERVICES.has(st);
  const hasProblemDescription = REPAIR_PROBLEM_RE.test(fullContext);

  return {
    subject: isTutoring && !SUBJECT_RE.test(fullContext),
    budget: !BUDGET_RE.test(fullContext),
    location: !LOCATION_RE.test(fullContext),
    time: !TIME_RE.test(fullContext),
    units: false,
    hours: false,
    // Only missing for AC/plumbing/electrical/mechanic and only if no problem described yet
    problem: isVisitQuoteService && !isNonProblemService && !hasProblemDescription,
  };
}

export function buildClarificationQuestion(
  missing: MissingFields,
  serviceLabel: string
): { en: string; urdu: string; romanUrdu: string } {
  const partsEn: string[] = [];
  const partsUrdu: string[] = [];
  const partsRoman: string[] = [];

  if (missing.subject) {
    partsEn.push('subject (e.g. O Level Math)');
    partsUrdu.push('مضمون (مثلاً O Level Math)');
    partsRoman.push('konsa subject chahiye (jaise O Level Math)');
  }
  if (missing.budget) {
    partsEn.push('budget in Rs');
    partsUrdu.push('بجٹ (روپے میں)');
    partsRoman.push('kitna budget hai (Rs mein)');
  }
  if (missing.location) {
    partsEn.push('your location (e.g. G-13, Islamabad)');
    partsUrdu.push('آپ کا علاقہ (مثلاً G-13)');
    partsRoman.push('aap kahan hain (jaise G-13)');
  }
  if (missing.time) {
    partsEn.push('preferred time (e.g. today evening)');
    partsUrdu.push('وقت (مثلاً آج شام)');
    partsRoman.push('kab chahiye (jaise aaj shaam)');
  }

  if (partsEn.length === 0) {
    return {
      en: `Please share more details for ${serviceLabel}.`,
      urdu: `${serviceLabel} کے لیے مزید تفصیلات بتائیں۔`,
      romanUrdu: `${serviceLabel} ke liye thori aur detail dein.`,
    };
  }

  return {
    en: `For ${serviceLabel}, please share: ${partsEn.join(', ')}.`,
    urdu: `${serviceLabel} کے لیے براہ کرم بتائیں: ${partsUrdu.join('، ')}۔`,
    romanUrdu: `${serviceLabel} ke liye batayein: ${partsRoman.join(', ')}.`,
  };
}

/** Trigger clarification if ANY critical field is missing */
export function hasMissingFields(missing: MissingFields): boolean {
  if (missing.subject) return true;
  // For minimum viable search: just need location. Budget and time are optional.
  return missing.location;
}

export function getNextClarificationStep(
  args: {
    hasService: boolean;
    serviceType?: string;
    missing: MissingFields;
  }
): ClarificationStep {
  if (!args.hasService) return 'service';
  if (args.missing.subject) return 'subject';

  const st = (args.serviceType || '').toLowerCase();
  const isVisitQuote = VISIT_QUOTE_SERVICES.has(st) || VISIT_QUOTE_SERVICES.has(args.serviceType || '');
  const isNonProblem = NON_PROBLEM_SERVICES.has(st);

  // FIX: only ask "problem" for AC/plumbing/electrical/mechanic
  // Never for carpenter, painter, tutor, etc.
  if (isVisitQuote && !isNonProblem && args.missing.problem) return 'problem';

  if (args.missing.location) return 'location';
  if (args.missing.budget) return 'budget';
  if (args.missing.time) return 'time';

  return null;
}
