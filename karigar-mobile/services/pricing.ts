export enum PricingModel {
  Fixed = 'fixed',
  VisitQuote = 'visit_quote',
  Hourly = 'hourly',
  Milestone = 'milestone',
}

export const PLATFORM_FEE_RATE = 0.09;

export const SERVICE_LABELS: Record<string, string> = {
  AC_repair: 'AC Repair',
  plumbing: 'Plumbing',
  electrical: 'Electrical',
  tutoring: 'Tutoring',
  beautician: 'Beauty',
  mechanic: 'Mechanic',
  driver: 'Driver',
  home_cleaning: 'Home Cleaning',
  carpenter: 'Carpenter',
  painter: 'Painter',
  freelancer: 'Freelancing',
  cook: 'Cook/Chef',
  security: 'Security',
  gardener: 'Gardener',
  tailor: 'Tailor',
  general: 'General Service',
};

export type FixedUnitConfig = {
  unitLabel: string; // e.g. "room", "unit", "hour", "day"
  /** If true, base rate represents per-unit price (most fixed services). */
  perUnit: boolean;
  minUnits?: number;
  maxUnits?: number;
  defaultUnits: number;
};

export type VisitQuoteConfig = {
  visitChargePkr: number;
  /** If final approved quote is >= threshold, visit charge is waived (deducted). */
  waiveIfQuoteAbovePkr: number;
  problemCategories: Array<{ id: string; label: string }>;
};

export type HourlyConfig = {
  minHours?: number;
  maxHours?: number;
  defaultHours: number;
  /** Suggested weekly session counts for estimates (customer can adjust later). */
  suggestedSessionsPerWeek: number[];
};

export type MilestoneConfig = {
  /** Suggested package presets (esp. freelancer). */
  packages?: Array<{
    id: string;
    title: string;
    pricePkr: number;
    deliverables: string[];
    milestones?: Array<{ title: string; amountPkr: number }>;
  }>;
};

export type ServicePricingConfig =
  | { model: PricingModel.Fixed; fixed: FixedUnitConfig }
  | { model: PricingModel.VisitQuote; visitQuote: VisitQuoteConfig }
  | { model: PricingModel.Hourly; hourly: HourlyConfig }
  | { model: PricingModel.Milestone; milestone: MilestoneConfig };

export const SERVICE_PRICING: Record<string, ServicePricingConfig> = {
  // 1) FIXED PRICE (Scope known upfront)
  home_cleaning: { model: PricingModel.Fixed, fixed: { unitLabel: 'room', perUnit: true, minUnits: 1, maxUnits: 10, defaultUnits: 2 } },
  beautician: { model: PricingModel.Fixed, fixed: { unitLabel: 'service items', perUnit: true, minUnits: 1, maxUnits: 10, defaultUnits: 1 } },
  driver: { model: PricingModel.Fixed, fixed: { unitLabel: 'km', perUnit: true, minUnits: 20, maxUnits: 500, defaultUnits: 25 } },
  security: { model: PricingModel.Fixed, fixed: { unitLabel: 'shift', perUnit: true, minUnits: 1, maxUnits: 30, defaultUnits: 1 } },
  gardener: { model: PricingModel.Fixed, fixed: { unitLabel: 'visit', perUnit: true, minUnits: 1, maxUnits: 8, defaultUnits: 1 } },
  delivery: { model: PricingModel.Fixed, fixed: { unitLabel: 'delivery', perUnit: true, minUnits: 1, maxUnits: 5, defaultUnits: 1 } },
  cook: { model: PricingModel.Fixed, fixed: { unitLabel: 'persons/dishes', perUnit: true, minUnits: 1, maxUnits: 20, defaultUnits: 2 } },
  tailor: { model: PricingModel.Fixed, fixed: { unitLabel: 'suits/items', perUnit: true, minUnits: 1, maxUnits: 10, defaultUnits: 1 } },

  // 2) VISIT CHARGE + POST-INSPECTION QUOTE (Scope unknown until arrival)
  AC_repair: {
    model: PricingModel.VisitQuote,
    visitQuote: {
      visitChargePkr: 500,
      waiveIfQuoteAbovePkr: 1500,
      problemCategories: [
        { id: 'no_cooling', label: 'Not cooling / low cooling' },
        { id: 'gas_leak', label: 'Gas leak / refill' },
        { id: 'noise', label: 'Noise / vibration' },
        { id: 'water_leak', label: 'Water leakage' },
      ],
    },
  },
  plumbing: {
    model: PricingModel.VisitQuote,
    visitQuote: {
      visitChargePkr: 400,
      waiveIfQuoteAbovePkr: 1000,
      problemCategories: [
        { id: 'leak', label: 'Leak / pipe burst' },
        { id: 'clog', label: 'Drain clog' },
        { id: 'fixture', label: 'Tap / commode / fixture' },
      ],
    },
  },
  electrical: {
    model: PricingModel.VisitQuote,
    visitQuote: {
      visitChargePkr: 400,
      waiveIfQuoteAbovePkr: 1000,
      problemCategories: [
        { id: 'no_power', label: 'No power / tripping' },
        { id: 'wiring', label: 'Wiring / short circuit' },
        { id: 'appliance', label: 'Appliance issue' },
      ],
    },
  },
  mechanic: {
    model: PricingModel.VisitQuote,
    visitQuote: {
      visitChargePkr: 600,
      waiveIfQuoteAbovePkr: 2000,
      problemCategories: [
        { id: 'no_start', label: 'Car won’t start' },
        { id: 'engine', label: 'Engine / overheating' },
        { id: 'battery', label: 'Battery / electrical' },
      ],
    },
  },
  carpenter: {
    model: PricingModel.VisitQuote,
    visitQuote: {
      visitChargePkr: 500,
      waiveIfQuoteAbovePkr: 1500,
      problemCategories: [
        { id: 'repair', label: 'Repair / fix' },
        { id: 'door', label: 'Door / lock / hinges' },
        { id: 'custom', label: 'Custom furniture' },
      ],
    },
  },
  painter: {
    model: PricingModel.VisitQuote,
    visitQuote: {
      visitChargePkr: 500,
      waiveIfQuoteAbovePkr: 3000,
      problemCategories: [
        { id: 'room', label: 'One room painting' },
        { id: 'home', label: 'Full home painting' },
        { id: 'touchup', label: 'Touch-up / patch' },
      ],
    },
  },

  // 3) HOURLY RATE
  tutoring: { model: PricingModel.Hourly, hourly: { defaultHours: 1, minHours: 1, maxHours: 4, suggestedSessionsPerWeek: [2, 3, 5] } },
  home_helper: { model: PricingModel.Hourly, hourly: { defaultHours: 2, minHours: 1, maxHours: 10, suggestedSessionsPerWeek: [3, 5, 6] } },
  maid: { model: PricingModel.Hourly, hourly: { defaultHours: 3, minHours: 2, maxHours: 10, suggestedSessionsPerWeek: [3, 5, 6] } },

  // 4) MILESTONE-BASED (Large projects / Freelance)
  freelancer: {
    model: PricingModel.Milestone,
    milestone: {
      packages: [
        {
          id: 'basic',
          title: 'Basic Package',
          pricePkr: 3000,
          deliverables: ['1 Concept', '2 Revisions'],
          milestones: [{ title: 'Final Delivery', amountPkr: 3000 }],
        },
        {
          id: 'standard',
          title: 'Standard Package',
          pricePkr: 6000,
          deliverables: ['2 Concepts', '4 Revisions', 'Source Files'],
          milestones: [
            { title: 'Draft concepts', amountPkr: 3000 },
            { title: 'Final handoff', amountPkr: 3000 },
          ],
        },
      ],
    },
  },
};

export function pricingForService(serviceType?: string): ServicePricingConfig {
  if (!serviceType) return { model: PricingModel.Fixed, fixed: { unitLabel: 'unit', perUnit: true, defaultUnits: 1 } };
  return SERVICE_PRICING[serviceType] || { model: PricingModel.Fixed, fixed: { unitLabel: 'unit', perUnit: true, defaultUnits: 1 } };
}

export function platformFeePkr(amountPkr: number): number {
  const base = Math.max(0, Number(amountPkr) || 0);
  return Math.round(base * PLATFORM_FEE_RATE);
}

export function clampInt(n: number, min: number, max: number) {
  const x = Math.round(Number(n) || 0);
  return Math.max(min, Math.min(max, x));
}

