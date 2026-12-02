import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Animated, 
  TextInput,
  Image,
  ActivityIndicator,
  Modal,
  Linking
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useStore, ProviderJob, Booking } from '../../store';
import { showAlert } from '../../services/alert';

const SERVICES_15 = [
  { id: 'AC_repair', label: 'AC Repair', icon: 'snow-outline' },
  { id: 'plumbing', label: 'Plumbing', icon: 'water-outline' },
  { id: 'electrical', label: 'Electrical', icon: 'flash-outline' },
  { id: 'tutoring', label: 'Tutoring', icon: 'book-outline' },
  { id: 'home_cleaning', label: 'Cleaning', icon: 'home-outline' },
  { id: 'driver', label: 'Driver', icon: 'car-outline' },
  { id: 'mechanic', label: 'Mechanic', icon: 'build-outline' },
  { id: 'carpenter', label: 'Carpenter', icon: 'hammer-outline' },
  { id: 'painter', label: 'Painter', icon: 'color-fill-outline' },
  { id: 'cook', label: 'Cook/Chef', icon: 'restaurant-outline' },
  { id: 'security', label: 'Security', icon: 'shield-checkmark-outline' },
  { id: 'gardener', label: 'Gardener', icon: 'leaf-outline' },
  { id: 'tailor', label: 'Tailor', icon: 'cut-outline' },
  { id: 'beautician', label: 'Beauty', icon: 'sparkles-outline' },
];

// ─── Live countdown timer ─────────────────────────────────────────────────
function LiveCountdown({ expiresAt }: { expiresAt?: string }) {
  const [secs, setSecs] = React.useState(() => {
    if (!expiresAt) return 5 * 60;
    return Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
  });
  React.useEffect(() => {
    const id = setInterval(() => {
      setSecs(s => {
        const left = expiresAt
          ? Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000))
          : Math.max(0, s - 1);
        if (left === 0) clearInterval(id);
        return left;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  const urgent = secs <= 60;
  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: 6,
      backgroundColor: urgent ? 'rgba(231,76,60,0.15)' : 'rgba(243,156,18,0.1)',
      paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8,
    }}>
      <Ionicons name="timer-outline" size={14} color={urgent ? '#E74C3C' : '#F39C12'} />
      <Text style={{ color: urgent ? '#E74C3C' : '#F39C12', fontSize: 11, fontWeight: '900' }}>
        {m}:{s.toString().padStart(2, '0')}
      </Text>
    </View>
  );
}

type JobTab = 'Incoming' | 'Active' | 'History';

export default function ProviderJobsScreen() {
  const router = useRouter();
  const {
    theme,
    providerActiveJob,
    setProviderActiveJob,
    bookingHistory,
    updateBookingStatus,
    updateBookingDisputeResponse,
    providerIncomingRequests,
    acceptIncomingRequest,
    declineIncomingRequest,
    submitProviderReviewOfCustomer,
    recordCustomerReviewReceived,
    notify
  } = useStore();

  const [tab, setTab] = useState<JobTab>('Incoming');
  const [selectedJob, setSelectedJob] = useState<Booking | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [providerResponse, setProviderResponse] = useState('');
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);

  // Rating states
  const [ratingVisible, setRatingVisible] = useState(false);
  const [ratingJob, setRatingJob] = useState<Booking | null>(null);
  const [stars, setStars] = useState(5);
  const [feedback, setFeedback] = useState('');
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteDetail, setQuoteDetail] = useState('');

  const isDark = theme === 'dark' || true;
  const bg = '#0A0A0F';
  const textMain = '#fff';
  const textSub = 'rgba(255,255,255,0.6)';
  const cardBg = 'rgba(255,255,255,0.05)';

  const activeJobsList = [
    ...(providerActiveJob ? [providerActiveJob] : []),
    ...bookingHistory.filter(b => ['pending', 'active', 'accepted', 'arrived', 'inspecting', 'in_progress'].includes(b.status || ''))
  ];
  // Deduplicate by ID
  const activeJobs = activeJobsList.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);
  const historyJobs = bookingHistory.filter(b => b.status === 'completed' || b.status === 'cancelled' || b.status === 'disputed' || b.status === 'resolved' || b.status === 'refunded');

  const handleAccept = (req: any) => {
    acceptIncomingRequest(req.id);
    setProviderActiveJob({
      id: req.id,
      customerName: req.customerName || 'Client',
      serviceType: req.service_type,
      locationLabel: req.location,
      budget: req.budget,
      urgency: req.urgency,
      status: 'accepted',
      createdAt: new Date().toISOString()
    });
    setTab('Active');
    notify('Job Accepted', `Navigating to ${req.location}...`, 'success');
  };

  const handleComplete = (jobId: string) => {
    const job = activeJobs.find(j => j.id === jobId);
    updateBookingStatus(jobId, 'completed');
    setProviderActiveJob(null);
    if (job) {
        setRatingJob(job);
        setRatingVisible(true);
    } else {
        setTab('History');
    }
  };

  const handleResume = (job: any) => {
    setProviderActiveJob({
      id: job.id,
      customerName: (job as any).customerName || 'Client',
      serviceType: (job as any).serviceType || (job as any).service_type,
      locationLabel: (job as any).locationLabel || (job as any).location,
      budget: (job as any).budget || (job as any).agreed_price,
      urgency: (job as any).urgency || 3,
      status: job.status,
      createdAt: job.createdAt || new Date().toISOString()
    });
    router.push('/(tabs)/provider-job-active');
  };

  const submitProviderRating = () => {
    if (!ratingJob) return;
    submitProviderReviewOfCustomer(ratingJob.id, stars, feedback || `Rated ${stars}/5`);
    recordCustomerReviewReceived(stars, feedback, ratingJob.id);
    setRatingVisible(false);
    setRatingJob(null);
    setFeedback('');
    setStars(5);
    notify('Rating Submitted', 'Thank you for helping us maintain high standards.', 'success');
    setTab('History');
  };

  const openDetails = (job: Booking) => {
    setSelectedJob(job);
    setDetailModalOpen(true);
    setProviderResponse(job.providerResponse || '');
  };

  const handleSubmitDisputeResponse = async () => {
    if (!selectedJob || !providerResponse.trim()) return;
    setIsSubmittingDispute(true);
    
    // Simulate AI Bilateral Review
    setTimeout(() => {
        updateBookingDisputeResponse(selectedJob.id, providerResponse, []);
        setIsSubmittingDispute(false);
        setDetailModalOpen(false);
        setSelectedJob(null);
        setProviderResponse('');
        showAlert("Response Submitted", "Karigar AI is now reviewing both sides for bilateral resolution.");
    }, 1500);
  };

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <View style={styles.header}>
          <View style={styles.headerTop}>
              <TouchableOpacity onPress={() => router.replace('/(tabs)/provider-home')} style={styles.backBtn}>
                  <Ionicons name="arrow-back" size={24} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Job Hub</Text>
              <View style={{ width: 40 }} />
          </View>
        <View style={styles.tabBar}>
          {(['Incoming', 'Active', 'History'] as JobTab[]).map(t => (
            <TouchableOpacity 
                key={t} 
                style={[styles.tab, tab === t && styles.activeTab]} 
                onPress={() => setTab(t)}
            >
              <Text style={[styles.tabText, tab === t && styles.activeTabText]}>{t}</Text>
              {t === 'Incoming' && providerIncomingRequests.length > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{providerIncomingRequests.length}</Text></View>}
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        
        {/* Incoming Tab */}
        {tab === 'Incoming' && (
          <View>
            {providerIncomingRequests.length === 0 ? (
                <View style={styles.emptyState}>
                    <Ionicons name="notifications-off-outline" size={60} color="rgba(255,255,255,0.1)" />
                    <Text style={styles.emptyText}>No Incoming Requests</Text>
                </View>
            ) : (
                providerIncomingRequests.map(req => (
                    <View key={req.id} style={styles.jobCard}>
                        <View style={styles.cardHeader}>
                            <View style={styles.servicePill}>
                                <Ionicons 
                                    name={SERVICES_15.find(s => s.id === req.serviceType)?.icon as any || 'construct-outline'} 
                                    size={14} 
                                    color="#14FFEC" 
                                />
                                <Text style={styles.servicePillText}>{req.serviceType?.replace('_', ' ').toUpperCase()}</Text>
                            </View>
                            <LiveCountdown expiresAt={req.expiresAt} />
                        </View>
                        <View style={styles.customerRow}>
                            <View style={styles.avatarPlaceholder}><Text style={styles.avatarChar}>{req.customerName?.[0] || 'C'}</Text></View>
                            <View style={{ flex: 1, marginLeft: 12 }}>
                                <Text style={styles.customerName}>{req.customerName || 'Anonymous'}</Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                    <Ionicons name="star" size={12} color="#F39C12" />
                                    <Text style={styles.trustScore}>{req.customerTrustScore || 70} Trust Score</Text>
                                </View>
                            </View>
                            <Text style={styles.price}>Rs {req.budget}</Text>
                        </View>
                        <View style={styles.locBox}>
                            <Ionicons name="location-outline" size={14} color="rgba(255,255,255,0.4)" />
                            <Text style={styles.locationLabel}>{req.location}</Text>
                        </View>
                        <View style={styles.cardActions}>
                            <TouchableOpacity style={styles.declineBtn} onPress={() => declineIncomingRequest(req.id)}>
                                <Text style={styles.declineText}>Decline</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.acceptBtn} onPress={() => handleAccept(req)}>
                                <Text style={styles.acceptText}>Accept Job</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ))
            )}
          </View>
        )}

        {/* Active Tab */}
        {tab === 'Active' && (
          <View>
            {activeJobs.length === 0 ? (
                <View style={styles.emptyState}>
                    <Ionicons name="construct-outline" size={60} color="rgba(255,255,255,0.1)" />
                    <Text style={styles.emptyText}>No Active Job</Text>
                    <TouchableOpacity style={styles.emptyBtn} onPress={() => setTab('Incoming')}>
                        <Text style={styles.emptyBtnText}>View Incoming</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                activeJobs.map(job => {
                    const serviceName = (job as any).serviceType || (job as any).service_type || 'Service';
                    const customerName = (job as any).customerName || 'Client';
                    const budget = (job as any).budget || (job as any).agreed_price || 0;
                    const location = (job as any).locationLabel || (job as any).location || 'Islamabad';

                    return (
                        <View key={job.id} style={[styles.jobCard, { borderColor: '#14FFEC', borderWidth: 1.5 }]}>
                            <View style={styles.activeHeader}>
                                <View style={styles.statusPill}>
                                    <View style={styles.pulseDot} />
                                    <Text style={styles.statusText}>{(job.status || 'ACTIVE').replace('_', ' ').toUpperCase()}</Text>
                                </View>
                                <Text style={styles.jobId}>#{job.id.slice(-5)}</Text>
                            </View>

                            <View style={styles.jobInfoRow}>
                                <View>
                                    <Text style={styles.activeTitle}>{serviceName.replace('_', ' ').toUpperCase()}</Text>
                                    <Text style={styles.activeCust}>Client: {customerName}</Text>
                                    <Text style={styles.activeLoc}><Ionicons name="location-sharp" size={12} color="#14FFEC" /> {location}</Text>
                                </View>
                                <View style={{ alignItems: 'flex-end' }}>
                                    <Text style={styles.activePrice}>Rs {budget}</Text>
                                    <Text style={styles.activeTimer}>Est: 45m</Text>
                                </View>
                            </View>
                            
                            <View style={styles.activeActionsGrid}>
                                {job.status === 'accepted' ? (
                                  <TouchableOpacity 
                                      style={[styles.activeActionBtn, { backgroundColor: '#14FFEC' }]} 
                                      onPress={() => {
                                          const loc = location || 'Islamabad';
                                          Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(loc)}`);
                                      }}
                                  >
                                      <Ionicons name="navigate" size={18} color="#000" />
                                      <Text style={[styles.activeActionText, { color: '#000' }]}>Go</Text>
                                  </TouchableOpacity>
                                ) : (
                                  <TouchableOpacity 
                                      style={[styles.activeActionBtn, { backgroundColor: 'rgba(255,255,255,0.05)' }]} 
                                      onPress={() => {
                                          updateBookingStatus(job.id, 'arrived');
                                          notify('Arrival Notified', 'Client has been informed of your arrival.', 'info');
                                      }}
                                  >
                                      <Ionicons name="location" size={18} color="#14FFEC" />
                                      <Text style={styles.activeActionText}>Arrived</Text>
                                  </TouchableOpacity>
                                )}
                                
                                <TouchableOpacity style={styles.activeActionBtn} onPress={() => handleResume(job)}>
                                    <Ionicons name="play" size={18} color="#14FFEC" />
                                    <Text style={styles.activeActionText}>{job.status === 'accepted' ? 'Start' : 'Resume'}</Text>
                                </TouchableOpacity>

                                <TouchableOpacity style={styles.activeActionBtn} onPress={() => router.push('/provider-customer-chat')}>
                                    <Ionicons name="chatbubbles" size={18} color="#14FFEC" />
                                    <Text style={styles.activeActionText}>Chat</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.activeActionBtn} onPress={() => Linking.openURL('tel:03001234567')}>
                                    <Ionicons name="call" size={18} color="#14FFEC" />
                                    <Text style={styles.activeActionText}>Call</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.activeActionBtn} onPress={() => {
                                    showAlert('Cancel Job', 'Are you sure?', [
                                        { text: 'No' },
                                        { text: 'Yes', style: 'destructive', onPress: () => {
                                            updateBookingStatus(job.id, 'cancelled');
                                            setProviderActiveJob(null);
                                        }}
                                    ]);
                                }}>
                                    <Ionicons name="close-circle" size={18} color="#E74C3C" />
                                    <Text style={[styles.activeActionText, { color: '#E74C3C' }]}>Cancel</Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.statusControlWrap}>
                                {(job.status === 'pending' || job.status === 'active' || job.status === 'accepted') && (
                                    <TouchableOpacity style={[styles.statusBtn, { backgroundColor: '#3498DB' }]} onPress={() => updateBookingStatus(job.id, 'arrived')}>
                                        <Text style={styles.statusBtnText}>I Have Arrived</Text>
                                    </TouchableOpacity>
                                )}
                                {job.status === 'arrived' && (
                                    <TouchableOpacity style={[styles.statusBtn, { backgroundColor: '#9B59B6' }]} onPress={() => updateBookingStatus(job.id, 'inspecting')}>
                                        <Text style={styles.statusBtnText}>Start Inspection</Text>
                                    </TouchableOpacity>
                                )}
                                {job.status === 'inspecting' && (
                                    <View style={styles.inspectionControls}>
                                        <TextInput 
                                            style={styles.quoteInput} 
                                            placeholder="Added Charges (Rs)" 
                                            placeholderTextColor="#666" 
                                            keyboardType="numeric"
                                            value={quoteAmount}
                                            onChangeText={setQuoteAmount}
                                        />
                                        <TouchableOpacity 
                                            style={[styles.statusBtn, { flex: 1 }]} 
                                            onPress={() => {
                                                if (quoteAmount) {
                                                    useStore.getState().requestAdditionalWork(job.id, { 
                                                        amountPkr: parseInt(quoteAmount), 
                                                        details: 'Additional work found during inspection' 
                                                    });
                                                    notify('Quote Sent', 'Waiting for customer approval...', 'success');
                                                    setQuoteAmount('');
                                                }
                                                updateBookingStatus(job.id, 'in_progress');
                                            }}
                                        >
                                            <Text style={styles.statusBtnText}>Send Quote & Start</Text>
                                        </TouchableOpacity>
                                    </View>
                                )}
                                {job.status === 'in_progress' && (
                                    <TouchableOpacity style={[styles.statusBtn, { backgroundColor: '#2ECC71' }]} onPress={() => handleComplete(job.id)}>
                                        <Text style={styles.statusBtnText}>Work Completed</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>
                    );
                })
            )}
          </View>
        )}

        {/* History Tab */}
        {tab === 'History' && (
          <View>
            {historyJobs.length === 0 ? (
                <View style={styles.emptyState}>
                    <Ionicons name="time-outline" size={60} color="rgba(255,255,255,0.1)" />
                    <Text style={styles.emptyText}>No History Yet</Text>
                </View>
            ) : (
                historyJobs.map(job => {
                    const serviceName = (job as any).serviceType || (job as any).service_type || 'Service';
                    const budget = (job as any).budget || (job as any).agreed_price || 0;
                    const bs = (job.status === 'completed' || job.status === 'resolved') 
                        ? { bg: 'rgba(46, 204, 113, 0.1)', color: '#2ECC71' }
                        : { bg: 'rgba(231, 76, 60, 0.1)', color: '#E74C3C' };

                    return (
                        <TouchableOpacity key={job.id} style={styles.jobCard} onPress={() => { setSelectedJob(job); setDetailModalOpen(true); }}>
                            <View style={styles.cardHeader}>
                                <Text style={styles.historyService}>{serviceName.replace('_', ' ').toUpperCase()}</Text>
                                <View style={[styles.statusBadge, { backgroundColor: bs.bg }]}>
                                    <Text style={{ color: bs.color, fontSize: 10, fontWeight: '900' }}>{job.status?.toUpperCase()}</Text>
                                </View>
                            </View>
                            <View style={styles.historyBottom}>
                                <Text style={styles.historyDate}>{job.createdAt ? new Date(job.createdAt).toLocaleDateString() : '—'}</Text>
                                <Text style={styles.historyPrice}>Rs {budget}</Text>
                            </View>
                            <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.2)" style={{ marginLeft: 10 }} />
                        </TouchableOpacity>
                    );
                })
            )}
          </View>
        )}

      </ScrollView>

      {/* Details / Dispute Modal */}
      <Modal visible={detailModalOpen} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
              <View style={styles.detailsSheet}>
                  <View style={styles.sheetHeader}>
                      <Text style={styles.sheetTitle}>Job Details</Text>
                      <TouchableOpacity onPress={() => setDetailModalOpen(false)}><Ionicons name="close" size={24} color="#fff" /></TouchableOpacity>
                  </View>
                  {selectedJob && (
                      <ScrollView contentContainerStyle={{ padding: 20 }}>
                          <View style={styles.detailCard}>
                              <Text style={styles.detailLabel}>Job ID</Text>
                              <Text style={styles.detailVal}>#{selectedJob.id}</Text>
                              
                              <Text style={styles.detailLabel}>Customer</Text>
                              <Text style={styles.detailVal}>{selectedJob.provider_name || 'Maheen T.'}</Text>
                              
                              <Text style={styles.detailLabel}>Final Price</Text>
                              <Text style={[styles.detailVal, { color: '#14FFEC', fontSize: 20 }]}>
                                Rs {typeof selectedJob.agreed_price === 'string' 
                                    ? (parseInt((selectedJob.agreed_price as string).replace(/[^0-9]/g, ''), 10) || 0)
                                    : (selectedJob.agreed_price || 0)}
                              </Text>

                              <Text style={styles.detailLabel}>Service</Text>
                              <Text style={styles.detailVal}>{((selectedJob as any).service_type || (selectedJob as any).serviceType || 'Service').replace('_', ' ')}</Text>
                          </View>

                          {selectedJob.status === 'disputed' && (
                              <View style={styles.disputeSection}>
                                  <View style={styles.disputeHeader}>
                                      <Ionicons name="alert-circle" size={20} color="#E74C3C" />
                                      <Text style={styles.disputeTitle}>CUSTOMER DISPUTE RAISED</Text>
                                  </View>
                                  <Text style={styles.customerEvidenceTitle}>Customer Explanation:</Text>
                                  <Text style={styles.customerEvidenceText}>{selectedJob.disputeText || 'Quality was not as expected.'}</Text>
                                  
                                  {selectedJob.disputeEvidenceUris && selectedJob.disputeEvidenceUris.length > 0 && (
                                      <View style={styles.evidenceGrid}>
                                          <Text style={styles.evidenceHint}>Customer Evidence Photo:</Text>
                                          <View style={styles.dummyEvidencePhoto}><Ionicons name="image" size={30} color="rgba(255,255,255,0.2)" /></View>
                                      </View>
                                  )}

                                  <View style={styles.divider} />

                                  <Text style={styles.providerResponseLabel}>Submit Your Side (Bilateral Review):</Text>
                                  <TextInput 
                                      style={styles.providerInput}
                                      placeholder="Explain your work, upload proof..."
                                      placeholderTextColor="rgba(255,255,255,0.3)"
                                      multiline
                                      value={providerResponse}
                                      onChangeText={setProviderResponse}
                                  />
                                  <TouchableOpacity style={styles.evidenceAddBtn}>
                                      <Ionicons name="camera" size={20} color="#fff" />
                                      <Text style={styles.evidenceAddText}>Add Your Evidence Photos</Text>
                                  </TouchableOpacity>

                                  <TouchableOpacity 
                                    style={styles.submitDisputeBtn} 
                                    onPress={handleSubmitDisputeResponse}
                                    disabled={isSubmittingDispute}
                                  >
                                      {isSubmittingDispute ? <ActivityIndicator color="#000" /> : <Text style={styles.submitDisputeText}>Submit Bilateral Evidence</Text>}
                                  </TouchableOpacity>
                              </View>
                          )}

                          {selectedJob.status === 'resolved' && (
                              <View style={styles.resolvedSection}>
                                  <Ionicons name="checkmark-circle" size={24} color="#2ECC71" />
                                  <Text style={styles.resolvedText}>Bilateral Review Complete: Resolution Applied.</Text>
                              </View>
                          )}
                      </ScrollView>
                  )}
              </View>
          </View>
      </Modal>

      {/* Provider Rates Customer Modal */}
      <Modal visible={ratingVisible} transparent animationType="slide">
          <View style={styles.modalOverlay}>
              <View style={[styles.modalBox, { backgroundColor: '#111827' }]}>
                  <Text style={styles.modalTitle}>Rate Your Customer</Text>
                  <Text style={styles.modalSub}>How was your experience with this client?</Text>
                  <View style={styles.ratingRow}>
                      {[1,2,3,4,5].map(s => (
                          <TouchableOpacity key={s} onPress={() => setStars(s)}>
                              <Ionicons name={s <= stars ? "star" : "star-outline"} size={36} color="#F39C12" />
                          </TouchableOpacity>
                      ))}
                  </View>
                  <TextInput
                      style={styles.ratingInput}
                      placeholder="Feedback (optional)..."
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      multiline
                      value={feedback}
                      onChangeText={setFeedback}
                  />
                  <TouchableOpacity style={styles.ratingSubmitBtn} onPress={submitProviderRating}>
                      <Text style={styles.ratingSubmitText}>Complete & Submit</Text>
                  </TouchableOpacity>
              </View>
          </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingTop: 60, backgroundColor: '#0F172A', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 15, marginBottom: 15 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  headerTitle: { color: '#fff', fontSize: 22, fontWeight: '900' },
  tabBar: { flexDirection: 'row', paddingHorizontal: 10 },
  tab: { flex: 1, paddingVertical: 15, alignItems: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent', position: 'relative' },
  activeTab: { borderBottomColor: '#14FFEC' },
  tabText: { color: 'rgba(255,255,255,0.4)', fontWeight: '900', fontSize: 13, letterSpacing: 1 },
  activeTabText: { color: '#14FFEC' },
  badge: { position: 'absolute', top: 12, right: 10, backgroundColor: '#E74C3C', borderRadius: 8, minWidth: 18, height: 18, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#0F172A' },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '900' },
  scroll: { padding: 15, paddingBottom: 120 },
  jobCard: { backgroundColor: '#1E293B', borderRadius: 24, padding: 20, marginBottom: 15, borderWidth: 1, borderColor: 'rgba(20, 255, 236, 0.1)' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  urgencyBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  urgencyText: { fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  timerWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(243, 156, 18, 0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  timerText: { color: '#F39C12', fontSize: 11, fontWeight: '900' },
  customerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatarPlaceholder: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#0D7377', justifyContent: 'center', alignItems: 'center' },
  avatarChar: { color: '#fff', fontSize: 20, fontWeight: '900' },
  customerName: { color: '#fff', fontSize: 16, fontWeight: '900' },
  servicePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(20, 255, 236, 0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  servicePillText: { color: '#14FFEC', fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  locBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.03)', padding: 12, borderRadius: 12, marginBottom: 20 },
  locationLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 13, flex: 1, fontWeight: '600' },
  trustScore: { color: '#2ECC71', fontSize: 12, fontWeight: '700', marginTop: 2 },
  price: { color: '#14FFEC', fontSize: 18, fontWeight: '900' },
  cardActions: { flexDirection: 'row', gap: 12 },
  declineBtn: { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', paddingVertical: 15, borderRadius: 15, alignItems: 'center' },
  declineText: { color: 'rgba(255,255,255,0.6)', fontWeight: '900' },
  acceptBtn: { flex: 2, backgroundColor: '#0D7377', paddingVertical: 15, borderRadius: 15, alignItems: 'center' },
  acceptText: { color: '#fff', fontWeight: '900' },
  activeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#2ECC7115', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  pulseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#2ECC71' },
  statusText: { color: '#2ECC71', fontSize: 11, fontWeight: '900' },
  jobId: { color: 'rgba(255,255,255,0.3)', fontSize: 12, fontWeight: '800' },
  jobInfoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  activeTitle: { color: '#fff', fontSize: 20, fontWeight: '900' },
  activeCust: { color: 'rgba(255,255,255,0.5)', marginTop: 4, fontSize: 13 },
  activeLoc: { color: '#14FFEC', fontSize: 12, marginTop: 6, fontWeight: '700' },
  activePrice: { color: '#14FFEC', fontSize: 22, fontWeight: '900' },
  activeTimer: { color: '#F39C12', fontSize: 12, fontWeight: '800', marginTop: 4 },
  activeActionsGrid: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  activeActionBtn: { flex: 1, backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 16, paddingVertical: 12, alignItems: 'center', gap: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  activeActionText: { color: '#14FFEC', fontSize: 10, fontWeight: '900' },
  statusControlWrap: { marginTop: 10 },
  statusBtn: { backgroundColor: '#0D7377', padding: 18, borderRadius: 18, alignItems: 'center' },
  statusBtnText: { color: '#fff', fontWeight: '900', fontSize: 16, letterSpacing: 0.5 },
  inspectionControls: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  quoteInput: { flex: 1, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 15, padding: 15, color: '#fff', fontSize: 14, fontWeight: '800', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  historyItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', padding: 18, borderRadius: 20, marginBottom: 12 },
  historyLeft: { flex: 1 },
  historyService: { color: '#fff', fontSize: 15, fontWeight: '800' },
  historyDate: { color: 'rgba(255,255,255,0.4)', fontSize: 11, marginTop: 4 },
  historyPrice: { color: '#fff', fontSize: 15, fontWeight: '900', textAlign: 'right' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginTop: 5 },
  statusBadgeText: { fontSize: 9, fontWeight: '900' },
  emptyState: { alignItems: 'center', marginTop: 100 },
  emptyText: { color: 'rgba(255,255,255,0.3)', fontSize: 16, fontWeight: '800', marginTop: 15 },
  emptyBtn: { marginTop: 20, backgroundColor: '#14FFEC20', paddingHorizontal: 25, paddingVertical: 12, borderRadius: 15, borderWidth: 1, borderColor: '#14FFEC' },
  emptyBtnText: { color: '#14FFEC', fontWeight: '900' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  detailsSheet: { backgroundColor: '#0A0A0F', borderTopLeftRadius: 30, borderTopRightRadius: 30, height: '85%' },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 25, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  sheetTitle: { color: '#fff', fontSize: 20, fontWeight: '900' },
  detailCard: { backgroundColor: 'rgba(255,255,255,0.04)', padding: 20, borderRadius: 20, marginBottom: 25 },
  detailLabel: { color: 'rgba(255,255,255,0.3)', fontSize: 11, fontWeight: '900', letterSpacing: 1, marginBottom: 4, marginTop: 15 },
  detailVal: { color: '#fff', fontSize: 16, fontWeight: '800' },
  disputeSection: { backgroundColor: 'rgba(231, 76, 60, 0.05)', padding: 20, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(231, 76, 60, 0.2)' },
  disputeHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 15 },
  disputeTitle: { color: '#E74C3C', fontWeight: '900', fontSize: 14, letterSpacing: 1 },
  customerEvidenceTitle: { color: '#fff', fontWeight: '800', fontSize: 13, marginBottom: 8 },
  customerEvidenceText: { color: 'rgba(255,255,255,0.6)', fontSize: 14, lineHeight: 22, fontStyle: 'italic' },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.05)', marginVertical: 20 },
  providerResponseLabel: { color: '#14FFEC', fontWeight: '900', fontSize: 13, marginBottom: 15 },
  providerInput: { backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 15, padding: 15, color: '#fff', fontSize: 15, textAlignVertical: 'top', height: 100 },
  evidenceAddBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 15, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.05)', marginTop: 15, borderStyle: 'dashed', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  evidenceAddText: { color: 'rgba(255,255,255,0.6)', fontSize: 12, fontWeight: '800' },
  submitDisputeBtn: { backgroundColor: '#14FFEC', padding: 18, borderRadius: 18, alignItems: 'center', marginTop: 25 },
  submitDisputeText: { color: '#000', fontWeight: '900', fontSize: 16 },
  resolvedSection: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(46, 204, 113, 0.1)', padding: 15, borderRadius: 15, marginTop: 20 },
  resolvedText: { color: '#2ECC71', fontWeight: '800', fontSize: 13, flex: 1 },
  evidenceGrid: { marginTop: 15 },
  evidenceHint: { color: 'rgba(255,255,255,0.4)', fontSize: 11, marginBottom: 8 },
  dummyEvidencePhoto: { width: 100, height: 100, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  modalBox: { width: '90%', padding: 25, borderRadius: 30, alignItems: 'center' },
  modalSub: { color: 'rgba(255,255,255,0.4)', fontSize: 14, marginBottom: 20 },
  ratingRow: { flexDirection: 'row', gap: 10, marginBottom: 25 },
  ratingInput: { backgroundColor: 'rgba(0,0,0,0.3)', width: '100%', borderRadius: 15, padding: 15, color: '#fff', height: 80, textAlignVertical: 'top', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  ratingSubmitBtn: { backgroundColor: '#14FFEC', width: '100%', padding: 18, borderRadius: 18, alignItems: 'center', marginTop: 25 },
  ratingSubmitText: { color: '#000', fontWeight: '900', fontSize: 16 },
});
