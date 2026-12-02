import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleLocalNotification } from '../services/pushNotifications';
import { PricingModel } from '../services/pricing';

export interface TraceStep {
  step: number;
  agent: string;
  action: string;
  duration_ms: number;
  output_summary?: string;
  role?: 'customer' | 'provider' | 'system';
}

export interface Provider {
  id: string;
  name: string;
  role?: string;
  service_types?: string[];
  rating: number;
  total_reviews?: number;
  reviews?: number;
  distance?: number;
  base_rate_pkr?: number;
  baseRate?: number;
  trust_score?: number;
  trustScore?: number;
  verified: boolean;
  cancellation_rate_30d?: number;
  score?: number;
  rank_reason_urdu?: string;
  avatar?: string;
}

export interface AgentResponse {
  service_type?: string;
  location?: string;
  urgency?: number;
  budget?: number;
  confidence?: number;
  response_en?: string;
  response_urdu?: string;
  trace_log: TraceStep[];
  providers?: Provider[];
  waitlist?: boolean;
  negotiation_result?: {
    negotiation_needed: boolean;
    agreed_price?: number;
    offer_urdu?: string;
    savings?: number;
    options?: Array<{
      type: 'scope' | 'time' | 'quality';
      price: number;
      offer_urdu: string;
      offer_en: string;
    }>;
  };
  booking_id?: string;
  needs_clarification?: boolean;
  clarification_question_urdu?: string;
  clarification_question_en?: string;
}

export interface Booking {
  id: string;
  provider_name?: string;
  service_type?: string;
  slot_time?: string;
  location?: string;
  agreed_price?: number;
  status?: string;
  createdAt?: string; 
  urgency?: number;
  pricingModel?: PricingModel;
  customerBudgetPkr?: number;
  platformFeePkr?: number;
  totalCustomerPkr?: number;
  originalPrice?: number;
  discountAmount?: number;
  discountPercent?: number;
  discountReason?: string;
  priceLocked?: boolean;
  priceLockExpiresAt?: string;
  refundAmount?: number;
  cancellationPolicy?: CancellationPolicyOption;
  tipAmount?: number;
  paymentMethod?: 'cash' | 'bank' | 'jazzcash' | 'easypaisa';
  disputeEvidence?: string[];
  disputeId?: string;
  disputeStatus?: 'open' | 'resolved' | 'rejected';
  customerRating?: number;
  customerReviewText?: string;
  fixedUnits?: number;
  fixedUnitLabel?: string;
  hourlyHours?: number;
  hourlySessionsPerWeek?: number;
  visitChargePkr?: number;
  visitPaid?: boolean;
  problemCategoryId?: string;
  quote?: ProviderQuote;
  quoteStatus?: QuoteStatus;
  additionalWork?: AdditionalWorkRequest;
  milestones?: Milestone[];
  disputeText?: string;
  disputeEvidenceUris?: string[];
  providerResponse?: string;
  providerEvidenceUris?: string[];
  triageCategory?: 'auto_resolve' | 'human_review';
  resolutionEta?: string;
}

export type QuoteStatus = 'none' | 'submitted' | 'approved' | 'declined';

export type PriceBreakdown = {
  inspection?: number;
  platform?: number;
  visit?: number;
  additional?: number;
  setup?: number;
  parts?: number;
  total: number;
};

export type ProviderQuote = {
  id: string;
  amountPkr: number;
  details: string;
  createdAt: string;
  waiveVisitCharge?: boolean;
  breakdown?: PriceBreakdown;
};

export type AdditionalWorkRequest = {
  id: string;
  amountPkr: number;
  details: string;
  createdAt: string;
  status: 'requested' | 'approved' | 'declined';
  breakdown?: PriceBreakdown;
};

export type Milestone = {
  id: string;
  title: string;
  amountPkr: number;
  status: 'proposed' | 'approved' | 'released';
};

export interface ChatSession {
  id: string;
  title: string;
  date: string;
  messages: Array<{role: 'user'|'ai', content: string, timestamp?: Date}>;
}

export type ProviderJobStatus = 'pending' | 'active' | 'arrived' | 'in_progress' | 'completed' | 'cancelled' | 'resolved' | 'disputed';

export interface ProviderJob {
  id: string;
  requestId?: string;
  customerName: string;
  customerPhone?: string;
  serviceType: string;
  locationLabel: string;
  location?: string;
  budget: number;
  urgency: number;
  distanceKm?: number;
  status: ProviderJobStatus;
  createdAt: string;
  breakdown?: PriceBreakdown;
}

export type SpecializationLevel = 'basic' | 'intermediate' | 'expert';
export type CancellationPolicyOption = 'free' | 'rs100' | 'no_cancel';

export interface ServiceProfile {
  serviceType: string;
  baseRatePkr: number;
  minBudgetPkr: number;
  notes: string;
  isActive: boolean;
  specialization: SpecializationLevel;
  yearsExperience: number;
  onTimeRate: number;
  travelRadiusKm: 2 | 5 | 10 | 999;
  availability: string[];
  preferredHours: string[];
  cancellationPolicy: CancellationPolicyOption;
}

export function defaultServiceProfile(serviceType: string): ServiceProfile {
  return {
    serviceType,
    baseRatePkr: 800,
    minBudgetPkr: 600,
    notes: '',
    isActive: true,
    specialization: 'intermediate',
    yearsExperience: 2,
    onTimeRate: 90,
    travelRadiusKm: 5,
    availability: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    preferredHours: ['Morning', 'Afternoon'],
    cancellationPolicy: 'free',
  };
}

export function normalizeServiceProfiles(input: unknown): Record<string, ServiceProfile> {
  if (!input) return {};
  if (Array.isArray(input)) {
    const rec: Record<string, ServiceProfile> = {};
    for (const row of input) {
      if (row?.serviceType) rec[row.serviceType] = { ...defaultServiceProfile(row.serviceType), ...row };
    }
    return rec;
  }
  if (typeof input === 'object') {
    const out: Record<string, ServiceProfile> = {};
    for (const [k, v] of Object.entries(input as any)) {
      const st = (v as any)?.serviceType || k;
      out[st] = { ...defaultServiceProfile(st), ...(v as any) };
    }
    return out;
  }
  return {};
}

export interface ScoreEvent {
  id: string;
  type: 'positive' | 'negative';
  label: string;
  points: number;
  timestamp: string;
}

export interface InAppChatMessage {
  id: string;
  from: 'customer' | 'provider';
  text: string;
  createdAt: string;
}

export interface ProviderDashboard {
  todayEarningsPkr: number;
  weekEarningsPkr: number;
  monthEarningsPkr: number;
  pendingJobs: number;
  activeJobs: number;
  completedJobs: number;
  lastPayoutPkr: number;
}

export interface CustomerReview {
  bookingId: string;
  stars: number;
  text: string;
  createdAt: string;
}

export interface DisputeCase {
  id: string;
  bookingId: string;
  category: string;
  description: string;
  evidenceUris: string[];
  status: 'open' | 'resolved';
  createdAt: string;
  resolvedAt?: string;
  winner?: 'customer' | 'provider';
  reason?: string;
}

interface AppState {
  sessionId: string;
  userId: string;
  messages: Array<{role: 'user'|'ai', content: string, timestamp: Date}>;
  currentResponse: AgentResponse | null;
  traceLog: TraceStep[];
  providers: Provider[];
  selectedProvider: Provider | null;
  currentBooking: Booking | null;
  isLoading: boolean;
  isDemoMode: boolean;
  demoModalVisible: boolean;
  theme: 'light' | 'dark';
  isProviderMode: boolean;
  notificationsEnabled: boolean;
  preferredSlot: string | null;
  serviceHistory: string[];
  providerMinBudget: number;
  firebaseUid: string | null;
  isAuthenticated: boolean;
  role: 'customer' | 'provider' | null;
  chatSessions: ChatSession[];
  userName: string;
  userEmail: string;
  userAddress: string;
  bookingHistory: Booking[];
  pendingServiceType: string | null;
  providerServices: string[];
  providerOnline: boolean;
  providerActiveJob: ProviderJob | null;
  providerServiceProfiles: Record<string, ServiceProfile>;
  providerVerified: boolean;
  providerScore: number;
  providerAvgRatingLocal: number;
  providerReviewCountLocal: number;
  providerDashboard: ProviderDashboard;
  inAppChatMessages: Record<string, InAppChatMessage[]>;
  customerPhone: string;
  providerPhone: string;
  providerIncomingRequests: IncomingRequest[];
  customerTrustScore: number;
  customerTrustBreakdown: {
    completedBookings: number;
    cancellations: number;
    disputesLost: number;
    providerReviewAvg: number;
    providerReviewCount: number;
  };
  providerResponseTimesSec: number[];
  providerResponseAvgSec: number;
  customerReviewCountLocal: number;
  customerReviewsReceived: CustomerReview[];
  disputes: DisputeCase[];
  chatEscalated: boolean;
  lastCustomerAiReplyAt: string | null;
  globalNotification: { title: string; body: string; type: 'success' | 'info' | 'warning' } | null;
  providerScoreHistory: ScoreEvent[];

  setLoading: (v: boolean) => void;
  addMessage: (role: 'user'|'ai', content: string) => void;
  setResponse: (r: AgentResponse) => void;
  setProviders: (p: Provider[]) => void;
  setSelectedProvider: (p: Provider | null) => void;
  setCurrentBooking: (b: Booking | null) => void;
  setDemoMode: (v: boolean) => void;
  setDemoModalVisible: (v: boolean) => void;
  setTheme: (t: 'light' | 'dark') => void;
  setProviderMode: (v: boolean) => void;
  setNotificationsEnabled: (v: boolean) => void;
  setPreferredSlot: (slot: string | null) => void;
  recordServiceHistory: (serviceType: string) => void;
  setProviderMinBudget: (n: number) => void;
  login: (role: 'customer' | 'provider', name: string, email: string, uid?: string) => void;
  logout: () => void;
  setUserName: (name: string) => void;
  setUserEmail: (email: string) => void;
  setUserAddress: (address: string) => void;
  updateProviderTrustScore: (id: string, newScore: number) => void;
  addBooking: (b: Booking) => void;
  setPendingServiceType: (t: string | null) => void;
  setProviderServices: (services: string[]) => void;
  setProviderOnline: (v: boolean) => void;
  setProviderActiveJob: (job: ProviderJob | null) => void;
  setProviderServiceProfiles: (profiles: Record<string, ServiceProfile> | ServiceProfile[]) => void;
  upsertProviderServiceProfile: (profile: Partial<ServiceProfile> & { serviceType: string }) => void;
  recordProviderReviewReceived: (stars: number) => void;
  setProviderVerified: (v: boolean) => void;
  setCustomerPhone: (phone: string) => void;
  setProviderPhone: (phone: string) => void;
  addInAppChatMessage: (threadId: string, msg: Omit<InAppChatMessage, 'id' | 'createdAt'> & { id?: string; createdAt?: string }) => void;
  submitProviderQuote: (bookingId: string, quote: { amountPkr: number; details: string; waiveVisitCharge?: boolean }) => void;
  respondToQuote: (bookingId: string, decision: 'approve' | 'decline') => void;
  requestAdditionalWork: (bookingId: string, req: { amountPkr: number; details: string }) => void;
  respondToAdditionalWork: (bookingId: string, decision: 'approve' | 'decline') => void;
  proposeMilestones: (bookingId: string, items: Array<{ title: string; amountPkr: number }>) => void;
  approveMilestone: (bookingId: string, milestoneId: string) => void;
  releaseMilestone: (bookingId: string, milestoneId: string) => void;
  calculateProviderScore: () => number;
  recomputeProviderDashboard: () => void;
  addIncomingRequest: (req: IncomingRequest) => void;
  acceptIncomingRequest: (reqId: string) => void;
  declineIncomingRequest: (reqId: string) => void;
  expireIncomingRequest: (reqId: string) => void;
  calculateCustomerScore: () => number;
  recordCustomerReviewReceived: (stars: number, text?: string, bookingId?: string) => void;
  submitProviderReviewOfCustomer: (bookingId: string, stars: number, text: string) => void;
  recordProviderResponseTime: (seconds: number) => void;
  addDispute: (d: DisputeCase) => void;
  setChatEscalated: (v: boolean) => void;
  markCustomerAiReply: () => void;
  notify: (title: string, body: string, type?: 'success' | 'info' | 'warning') => void;
  dismissNotification: () => void;
  resolveDispute: (bookingId: string) => number;
  getUserContext: () => any;
  addTraceStep: (agent: string, action: string, duration_ms?: number) => void;
  updateBookingStatus: (bookingId: string, status: string) => void;
  addScoreEvent: (e: Omit<ScoreEvent, 'id' | 'timestamp'>) => void;
  recordLateArrival: (minutesLate: number) => void;
  triggerReRanking: () => void;
  updateBookingDisputeResponse: (bookingId: string, response: string, evidenceUris: string[]) => void;
  saveCurrentSession: () => void;
  loadSession: (id: string) => void;
  startNewSession: () => void;
  clearSession: () => void;
}

export type IncomingRequest = {
  id: string;
  service_type: string;
  location: string;
  budget: number;
  urgency: number;
  minutes_ago: number;
  status: string;
  customerName?: string;
  customerPhone?: string;
  distance_km?: number;
  expiresAt?: string;
  customerTrustScore?: number;
};

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      sessionId: `session-${Date.now()}`,
      userId: 'user-demo',
      messages: [],
      currentResponse: null,
      traceLog: [],
      providers: [],
      selectedProvider: null,
      currentBooking: null,
      isLoading: false,
      isDemoMode: false,
      demoModalVisible: false,
      theme: 'dark',
      isProviderMode: false,
      notificationsEnabled: true,
      preferredSlot: null,
      serviceHistory: [],
      providerMinBudget: 500,
      firebaseUid: null,
      isAuthenticated: false,
      role: null,
      chatSessions: [],
      userName: '',
      userEmail: '',
      userAddress: '',
      bookingHistory: [],
      pendingServiceType: null,
      providerServices: [],
      providerOnline: false,
      providerActiveJob: null,
      providerServiceProfiles: {},
      providerVerified: false,
      providerScore: 80,
      providerAvgRatingLocal: 4.6,
      providerReviewCountLocal: 0,
      providerDashboard: {
        todayEarningsPkr: 0,
        weekEarningsPkr: 0,
        monthEarningsPkr: 0,
        pendingJobs: 0,
        activeJobs: 0,
        completedJobs: 0,
        lastPayoutPkr: 0,
      },
      inAppChatMessages: {},
      customerPhone: '+923001234567',
      providerPhone: '+923009876543',
      providerIncomingRequests: [],
      customerTrustScore: 72,
      customerTrustBreakdown: {
        completedBookings: 0,
        cancellations: 0,
        disputesLost: 0,
        providerReviewAvg: 4.2,
        providerReviewCount: 0,
      },
      providerResponseTimesSec: [],
      providerResponseAvgSec: 0,
      customerReviewCountLocal: 0,
      customerReviewsReceived: [],
      disputes: [],
      chatEscalated: false,
      lastCustomerAiReplyAt: null,
      globalNotification: null,
      providerScoreHistory: [],

      setLoading: (v) => set({ isLoading: v }),
      addMessage: (role, content) => set((s) => ({
        messages: [...s.messages, {role, content, timestamp: new Date()}]
      })),
      setResponse: (r) => set({
        currentResponse: r,
        traceLog: r.trace_log || [],
        providers: r.providers || []
      }),
      setProviders: (p) => set({ providers: p }),
      setSelectedProvider: (p) => set({ selectedProvider: p }),
      setCurrentBooking: (b) => set({ currentBooking: b }),
      setDemoMode: (v) => set({ isDemoMode: v }),
      setDemoModalVisible: (v) => set({ demoModalVisible: v }),
      setTheme: (theme) => set({ theme }),
      setProviderMode: (v) => set({ isProviderMode: v, role: v ? 'provider' : 'customer' }),
      setNotificationsEnabled: (v) => set({ notificationsEnabled: v }),
      setPreferredSlot: (slot) => set({ preferredSlot: slot }),
      recordServiceHistory: (serviceType) => set((state) => {
        const next = [serviceType, ...state.serviceHistory.filter((s) => s !== serviceType)].slice(0, 12);
        return { serviceHistory: next };
      }),
      setProviderMinBudget: (n) => set({ providerMinBudget: n }),
      login: (role, name, email, uid) => set({
        isAuthenticated: true,
        role,
        userName: name,
        userEmail: email,
        isProviderMode: role === 'provider',
        firebaseUid: uid || null,
        userId: uid || `user-${email.split('@')[0]}`,
      }),
      logout: () => set({
        isAuthenticated: false,
        role: null,
        userName: '',
        userEmail: '',
        isProviderMode: false,
        firebaseUid: null,
        messages: [],
        currentBooking: null,
        providerActiveJob: null
      }),
      setUserName: (name) => set({ userName: name }),
      setUserEmail: (email) => set({ userEmail: email }),
      setUserAddress: (address) => set({ userAddress: address }),
      updateProviderTrustScore: (id, newScore) => set((state) => {
        const providers = state.providers.map(p => p.id === id ? { ...p, trust_score: newScore } : p);
        return { providers };
      }),
      addBooking: (b) => set((state) => ({
        bookingHistory: [b, ...state.bookingHistory.filter(h => h.id !== b.id)],
        currentBooking: b
      })),
      setPendingServiceType: (t) => set({ pendingServiceType: t }),
      setProviderServices: (s) => set({ providerServices: s }),
      setProviderOnline: (v) => set({ providerOnline: v }),
      setProviderActiveJob: (job) => set({ providerActiveJob: job }),
      setProviderServiceProfiles: (profiles) => set({ providerServiceProfiles: normalizeServiceProfiles(profiles) }),
      upsertProviderServiceProfile: (profile) => set((state) => {
        const next = { ...state.providerServiceProfiles };
        next[profile.serviceType] = { ...defaultServiceProfile(profile.serviceType), ...next[profile.serviceType], ...profile };
        return { providerServiceProfiles: next };
      }),
      recordProviderReviewReceived: (stars) => set((state) => {
          const n = state.providerReviewCountLocal + 1;
          const avg = (state.providerAvgRatingLocal * state.providerReviewCountLocal + stars) / n;
          return { providerReviewCountLocal: n, providerAvgRatingLocal: avg };
      }),
      setProviderVerified: (v) => set({ providerVerified: v }),
      setCustomerPhone: (p) => set({ customerPhone: p }),
      setProviderPhone: (p) => set({ providerPhone: p }),
      addInAppChatMessage: (threadId, msg) => set((state) => {
          const thread = state.inAppChatMessages[threadId] || [];
          return {
              inAppChatMessages: {
                  ...state.inAppChatMessages,
                  [threadId]: [...thread, { ...msg, id: msg.id || Date.now().toString(), createdAt: msg.createdAt || new Date().toISOString() } as InAppChatMessage]
              }
          };
      }),
      submitProviderQuote: (id, quote) => set(s => {
        const update = (b: any) => b.id === id ? { ...b, quote: { ...quote, id: Date.now().toString(), createdAt: new Date().toISOString() }, quoteStatus: 'submitted' as const } : b;
        return {
          bookingHistory: s.bookingHistory.map(update),
          currentBooking: s.currentBooking && s.currentBooking.id === id ? update(s.currentBooking) : s.currentBooking
        };
      }),
      respondToQuote: (id, decision) => set(s => {
        const update = (b: any) => b.id === id ? { ...b, quoteStatus: decision === 'approve' ? 'approved' : 'declined' } : b;
        return {
          bookingHistory: s.bookingHistory.map(update),
          currentBooking: s.currentBooking && s.currentBooking.id === id ? update(s.currentBooking) : s.currentBooking
        };
      }),
      requestAdditionalWork: (id, req) => set(s => {
        const update = (b: any) => b.id === id ? { 
          ...b, 
          additionalWork: { ...req, id: `AW-${Date.now()}`, createdAt: new Date().toISOString(), status: 'requested' as const } 
        } : b;
        return {
          bookingHistory: s.bookingHistory.map(update),
          currentBooking: s.currentBooking && s.currentBooking.id === id ? update(s.currentBooking) : s.currentBooking,
          providerActiveJob: s.providerActiveJob && s.providerActiveJob.id === id ? update(s.providerActiveJob) : s.providerActiveJob
        };
      }),
      respondToAdditionalWork: (id, decision) => set(s => {
        const update = (b: any) => {
          if (b.id === id && b.additionalWork) {
            const status = decision === 'approve' ? 'approved' : 'declined';
            const priceInc = decision === 'approve' ? Number(b.additionalWork.amountPkr) : 0;
            const currentPrice = typeof b.agreed_price === 'string' 
              ? (parseInt(b.agreed_price.replace(/[^0-9]/g, ''), 10) || 0)
              : (Number(b.agreed_price) || 0);
            
            const breakdown = b.additionalWork.breakdown;
            return { 
              ...b, 
              agreed_price: currentPrice + priceInc, 
              budget: currentPrice + priceInc, // Update budget for provider view
              additionalWork: { ...b.additionalWork, status },
              breakdown: status === 'approved' ? breakdown : b.breakdown 
            };
          }
          return b;
        };
        return {
          bookingHistory: s.bookingHistory.map(update),
          currentBooking: s.currentBooking && s.currentBooking.id === id ? update(s.currentBooking) : s.currentBooking,
          providerActiveJob: s.providerActiveJob && s.providerActiveJob.id === id ? update(s.providerActiveJob) : s.providerActiveJob
        };
      }),
      proposeMilestones: (id, items) => set(s => ({
          bookingHistory: s.bookingHistory.map(b => b.id === id ? { ...b, milestones: items.map(it => ({ ...it, id: Math.random().toString(), status: 'proposed' })) } : b)
      })),
      approveMilestone: (id, mid) => set(s => ({
          bookingHistory: s.bookingHistory.map(b => b.id === id ? { ...b, milestones: b.milestones?.map(m => m.id === mid ? { ...m, status: 'approved' } : m) } : b)
      })),
      releaseMilestone: (id, mid) => set(s => ({
          bookingHistory: s.bookingHistory.map(b => b.id === id ? { ...b, milestones: b.milestones?.map(m => m.id === mid ? { ...m, status: 'released' } : m) } : b)
      })),
      calculateProviderScore: () => {
          const s = get();
          const ratingFactor = (s.providerAvgRatingLocal / 5) * 40;
          const volumeFactor = Math.min(s.providerReviewCountLocal / 20, 1) * 20;
          const verifiedFactor = s.providerVerified ? 20 : 0;
          const responseFactor = Math.max(0, (1 - (s.providerResponseAvgSec / 600))) * 20;
          const finalScore = Math.min(100, Math.round(ratingFactor + volumeFactor + verifiedFactor + responseFactor));
          set({ providerScore: finalScore });
          return finalScore;
      },
      recomputeProviderDashboard: () => {
          const history = get().bookingHistory;
          const now = new Date();
          const startOfToday = new Date(now.setHours(0,0,0,0)).getTime();
          const pastMonth = Date.now() - (30 * 24 * 60 * 60 * 1000);
          
          let today = 0, month = 0, comp = 0, act = 0, pend = 0;
          history.forEach(b => {
              const ts = new Date(b.createdAt || 0).getTime();
              // Only count earnings for completed/resolved jobs
              const isEarned = b.status === 'completed' || b.status === 'resolved' || b.status === 'refunded';
              
              const rawPrice = b.agreed_price;
              const val = typeof rawPrice === 'string' 
                ? (parseInt(rawPrice.replace(/[^0-9]/g, ''), 10) || 0)
                : (Number(rawPrice) || 0);

              if (isEarned) {
                if (ts >= startOfToday) today += val;
                if (ts >= pastMonth) month += val;
              }

              if (b.status === 'completed') comp++;
              else if (['active','arrived','in_progress','inspecting','accepted','confirmed'].includes(b.status || '')) act++;
              else if (b.status === 'pending') pend++;
          });
          
          set({ providerDashboard: {
              todayEarningsPkr: today,
              weekEarningsPkr: Math.round(today * 3.5),
              monthEarningsPkr: month,
              pendingJobs: pend,
              activeJobs: act,
              completedJobs: comp,
              lastPayoutPkr: today > 0 ? today : 0
          }});
      },
      addIncomingRequest: (req) => set(s => ({ providerIncomingRequests: [req, ...s.providerIncomingRequests] })),
      acceptIncomingRequest: (id) => {
        const req = get().providerIncomingRequests.find(r => r.id === id);
        if (req) {
          const newBooking: Booking = {
            id: req.id,
            provider_name: get().userName || 'Ayesha B.',
            service_type: req.service_type,
            location: req.location,
            budget: req.budget,
            agreed_price: req.budget,
            status: 'accepted',
            createdAt: new Date().toISOString(),
            urgency: req.urgency,
            customerRating: 4.8
          };
          set(s => ({ 
            bookingHistory: [newBooking, ...s.bookingHistory],
            providerIncomingRequests: s.providerIncomingRequests.filter(r => r.id !== id) 
          }));
          get().recomputeProviderDashboard();
        }
      },
      declineIncomingRequest: (id) => set(s => ({ providerIncomingRequests: s.providerIncomingRequests.filter(r => r.id !== id) })),
      expireIncomingRequest: (id) => set(s => ({ providerIncomingRequests: s.providerIncomingRequests.filter(r => r.id !== id) })),
      calculateCustomerScore: () => {
        const history = get().bookingHistory;
        const comp = history.filter(b => b.status === 'completed' || b.status === 'done').length;
        const cancels = history.filter(b => b.status === 'cancelled').length;
        const disputes = history.filter(b => b.status === 'disputed' || b.disputeStatus === 'open').length;
        
        const base = 70;
        const bonus = Math.min(20, comp * 2);
        const penalty = Math.min(40, cancels * 5 + disputes * 10);
        const finalScore = Math.min(100, Math.max(0, base + bonus - penalty));
        
        set({
          customerTrustScore: finalScore,
          customerTrustBreakdown: {
            completedBookings: comp,
            cancellations: cancels,
            disputesLost: disputes,
            providerReviewAvg: 4.5,
            providerReviewCount: comp
          }
        });
        return finalScore;
      },
      recordCustomerReviewReceived: (stars) => {},
      submitProviderReviewOfCustomer: (bid, stars, text) => {},
      recordProviderResponseTime: (sec) => set(s => {
          const times = [...s.providerResponseTimesSec, sec].slice(-20);
          const avg = times.reduce((a, b) => a + b, 0) / times.length;
          return { providerResponseTimesSec: times, providerResponseAvgSec: avg };
      }),
      addDispute: (d) => set(s => ({ disputes: [d, ...s.disputes] })),
      setChatEscalated: (v) => set({ chatEscalated: v }),
      markCustomerAiReply: () => set({ lastCustomerAiReplyAt: new Date().toISOString() }),
      notify: (title, body, type = 'info') => set({ globalNotification: { title, body, type } }),
      dismissNotification: () => set({ globalNotification: null }),
      resolveDispute: (bookingId, triageResult?: { category?: string; resolution?: string; status?: string; eta?: string }) => {
        const b = get().bookingHistory.find(x => x.id === bookingId);
        const isAuto = triageResult?.category === 'auto_resolve' || !triageResult;
        
        if (isAuto) {
          const refundAmount = (Number(b?.agreed_price) || 0) * 0.25;
          get().addTraceStep('dispute', `Resolution reached: Automated 25% partial refund issued via Booking Agent reconciliation.`, 1500);
          set(s => ({
            bookingHistory: s.bookingHistory.map(x => x.id === bookingId ? { ...x, status: 'resolved', refundAmount, triageCategory: 'auto_resolve' } : x)
          }));
          return refundAmount;
        } else {
          // Human review path
          get().addTraceStep('dispute', `Subjective dispute detected: Escalated to Human Admin Review (24h SLA).`, 1200);
          set(s => ({
            bookingHistory: s.bookingHistory.map(x => x.id === bookingId ? { ...x, status: 'under_review_admin', triageCategory: 'human_review', resolutionEta: triageResult.eta } : x)
          }));
          return 0;
        }
      },
      getUserContext: () => ({
          role: get().role,
          name: get().userName,
          address: get().userAddress,
          bookingsCount: get().bookingHistory.length,
          trustScore: get().customerTrustScore,
          recentServices: get().serviceHistory.slice(0, 3)
      }),
      addTraceStep: (agent, action, duration_ms = 100) => set(s => {
          const role = get().role || 'customer';
          return {
            traceLog: [...s.traceLog, { step: s.traceLog.length + 1, agent, action, duration_ms, role }]
          };
      }),
      updateBookingStatus: (id, status) => {
        const update = (b: any) => b.id === id ? { ...b, status } : b;
        set(s => ({
          bookingHistory: s.bookingHistory.map(update),
          currentBooking: s.currentBooking && s.currentBooking.id === id ? update(s.currentBooking) : s.currentBooking,
          providerActiveJob: s.providerActiveJob && s.providerActiveJob.id === id ? update(s.providerActiveJob) : s.providerActiveJob
        }));
        get().recomputeProviderDashboard();
      },
      addScoreEvent: (e) => set(s => ({
          providerScoreHistory: [{ ...e, id: Date.now().toString(), timestamp: new Date().toISOString() }, ...s.providerScoreHistory]
      })),
      recordLateArrival: (min) => set(s => {
          const score = Math.max(0, s.providerScore - (min > 10 ? 5 : 2));
          return { providerScore: score };
      }),
      triggerReRanking: () => {},
      updateBookingDisputeResponse: (id, response, uris) => set(s => ({
          bookingHistory: s.bookingHistory.map(b => b.id === id ? { ...b, providerResponse: response, providerEvidenceUris: uris } : b)
      })),
      saveCurrentSession: () => set(state => {
          const existingIdx = state.chatSessions.findIndex(s => s.id === state.sessionId);
          const title = state.messages[0]?.content.slice(0, 30) || 'New Conversation';
          const newSession: ChatSession = {
              id: state.sessionId,
              title: existingIdx >= 0 ? state.chatSessions[existingIdx].title : title,
              date: new Date().toLocaleDateString(),
              messages: state.messages.map(m => ({ ...m }))
          };
          const nextSessions = [...state.chatSessions];
          if (existingIdx >= 0) nextSessions[existingIdx] = newSession;
          else nextSessions.unshift(newSession);
          return { chatSessions: nextSessions };
      }),
      loadSession: (id) => set(state => {
          const sess = state.chatSessions.find(s => s.id === id);
          if (!sess) return {};
          return {
              sessionId: sess.id,
              messages: sess.messages.map(m => ({ ...m, timestamp: m.timestamp || new Date() })),
              currentResponse: null
          };
      }),
      startNewSession: () => {
          get().saveCurrentSession();
          set({
              sessionId: `session-${Date.now()}`,
              messages: [],
              currentResponse: null,
              traceLog: [],
              providers: []
          });
      },
      clearSession: () => set({ messages: [], currentResponse: null, traceLog: [], providers: [], sessionId: `session-${Date.now()}` }),
    }),
    {
      name: 'karigar-store-v3',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
