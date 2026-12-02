import { useCallback, useEffect, useState } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  Brain,
  ClipboardCheck,
  FileSearch,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  Stethoscope,
  TrendingUp,
  UserCircle,
  X,
} from 'lucide-react';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { DashboardHome, type NavSection } from './components/DashboardHome';
import { HealthProfileView } from './components/HealthProfileView';
import { ScreeningView } from './components/ScreeningView';
import { ReportAnalysisView } from './components/ReportAnalysisView';
import { AIExplanationView } from './components/AIExplanationView';
import { HealthMonitoringView } from './components/HealthMonitoringView';
import { HealthTrackingView } from './components/HealthTrackingView';
import { RecommendationsView } from './components/RecommendationsView';
import { SettingsView } from './components/SettingsView';
import { api } from './lib/api';
import { getT } from './lib/i18n';
import type {
  HealthProfile,
  Language,
  MedicalReport,
  SmartRecommendation,
  UserAccount,
} from './shared/types';

type AppScreen = 'landing' | 'auth' | 'workspace';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('landing');
  const [bootstrapping, setBootstrapping] = useState(true);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [profile, setProfile] = useState<HealthProfile | null>(null);
  const [reports, setReports] = useState<MedicalReport[]>([]);
  const [recommendations, setRecommendations] = useState<SmartRecommendation[]>([]);

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [lang, setLang] = useState<Language>('en');
  const [reducedMotion, setReducedMotion] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    const [repRes, recRes] = await Promise.all([
      api.getReports(),
      api.getRecommendations(),
    ]);
    setReports(repRes.reports);
    setRecommendations(recRes.recommendations);
    if (repRes.reports.length > 0) {
      setSelectedReportId((prev) => prev || repRes.reports[0].id);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await api.me();
        if (!active) return;
        setUser(me.user);
        setProfile(me.profile);
        if (me.profile?.preferredLanguage) {
          setLang(me.profile.preferredLanguage);
        }
        await loadWorkspaceData();
        if (active) setScreen('workspace');
      } catch {
        // Not signed in yet; remain on landing page
      } finally {
        if (active) setBootstrapping(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  const handleAuthenticated = async (data: {
    user: UserAccount;
    profile: HealthProfile | null;
  }) => {
    setUser(data.user);
    setProfile(data.profile);
    if (data.profile?.preferredLanguage) {
      setLang(data.profile.preferredLanguage);
    }
    await loadWorkspaceData();
    setActiveNav('dashboard');
    setScreen('workspace');
  };

  const handleLogout = async () => {
    await api.logout().catch(() => undefined);
    setUser(null);
    setProfile(null);
    setReports([]);
    setRecommendations([]);
    setSelectedReportId(null);
    setScreen('landing');
  };

  const handleChangeLang = async (nextLang: Language) => {
    setLang(nextLang);
    if (user && profile) {
      try {
        const res = await api.updateProfile({ ...profile, preferredLanguage: nextLang });
        setProfile(res.profile);
      } catch {
        // Keep local language switch active
      }
    }
  };

  const t = getT(lang);

  const navItems: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: t.sidebar.dashboard, icon: LayoutDashboard },
    { id: 'profile', label: t.sidebar.profile, icon: UserCircle },
    { id: 'screening', label: t.sidebar.screening, icon: ClipboardCheck },
    { id: 'analysis', label: t.sidebar.analysis, icon: FileSearch },
    { id: 'explanation', label: t.sidebar.explanation, icon: Brain },
    { id: 'monitoring', label: t.sidebar.monitoring, icon: ShieldAlert },
    { id: 'tracking', label: t.sidebar.tracking, icon: TrendingUp },
    { id: 'recommendations', label: t.sidebar.recommendations, icon: Stethoscope },
    { id: 'settings', label: t.sidebar.settings, icon: Settings },
  ];

  const handleNavigate = (section: NavSection, reportId?: string) => {
    if (reportId) setSelectedReportId(reportId);
    setActiveNav(section);
    setMobileMenuOpen(false);
  };

  if (bootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3F8FC]">
        <div className="flex items-center gap-3 text-sm font-semibold text-[#102A43]">
          <Activity className="h-5 w-5 text-[#163B59]" />
          <span>Loading MediLens AI...</span>
        </div>
      </div>
    );
  }

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
      {screen === 'landing' && (
        <LandingPage
          lang={lang}
          onChangeLang={handleChangeLang}
          onGetStarted={() => setScreen('auth')}
          reducedMotion={reducedMotion}
        />
      )}

      {screen === 'auth' && (
        <AuthView
          lang={lang}
          onChangeLang={handleChangeLang}
          onBackToLanding={() => setScreen('landing')}
          onAuthenticated={handleAuthenticated}
        />
      )}

      {screen === 'workspace' && user && (
        <div className="flex min-h-screen bg-[#F3F8FC] text-[#183247]">
          {/* Desktop Navy Sidebar */}
          <aside className="hidden lg:flex lg:w-68 lg:shrink-0 lg:flex-col lg:justify-between bg-[#102A43] text-white">
            <div>
              <div className="border-b border-white/10 px-6 py-5">
                <p className="font-display text-lg font-bold tracking-tight text-white">
                  MediLens AI
                </p>
                <p className="mt-0.5 truncate text-xs text-[#A8E6B0]">
                  {profile?.fullName || user.email}
                </p>
              </div>

              <nav className="space-y-1 px-3 py-4" aria-label="Workspace navigation">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#A8E6B0] font-semibold text-[#102A43]'
                          : 'text-[#D8E5F0] hover:bg-[#163B59] hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-3 border-t border-white/10 p-4">
              <div className="flex items-center justify-between rounded-lg bg-[#163B59] p-1">
                <button
                  type="button"
                  onClick={() => handleChangeLang('en')}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    lang === 'en' ? 'bg-[#A8E6B0] text-[#102A43]' : 'text-white/80'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeLang('ta')}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    lang === 'ta' ? 'bg-[#A8E6B0] text-[#102A43]' : 'text-white/80'
                  }`}
                >
                  தமிழ்
                </button>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 py-2.5 text-xs font-semibold text-[#D8E5F0] hover:bg-[#163B59] hover:text-white transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>{t.sidebar.logout}</span>
              </button>
            </div>
          </aside>

          {/* Main Viewport */}
          <div className="flex min-w-0 flex-1 flex-col">
            {/* Mobile Top Header */}
            <header className="flex items-center justify-between border-b border-[#DCE7F2] bg-white px-4 py-3 lg:hidden">
              <span className="font-display text-base font-bold text-[#102A43]">MediLens AI</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleChangeLang(lang === 'en' ? 'ta' : 'en')}
                  className="rounded-lg border border-[#DCE7F2] bg-[#F3F8FC] px-2.5 py-1.5 text-xs font-semibold text-[#102A43]"
                >
                  {lang === 'en' ? 'தமிழ்' : 'EN'}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  aria-label="Toggle menu"
                  className="rounded-lg bg-[#102A43] p-2 text-white"
                >
                  {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>
              </div>
            </header>

            {mobileMenuOpen && (
              <div className="border-b border-[#DCE7F2] bg-[#102A43] px-4 py-3 text-white lg:hidden">
                <nav className="grid grid-cols-2 gap-1.5">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeNav === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavigate(item.id)}
                        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                          active ? 'bg-[#A8E6B0] font-semibold text-[#102A43]' : 'text-[#D8E5F0]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 py-2 text-xs font-semibold text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.sidebar.logout}</span>
                </button>
              </div>
            )}

            <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeNav}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                >
                  {activeNav === 'dashboard' && (
                    <DashboardHome
                      user={user}
                      profile={profile}
                      reports={reports}
                      recommendations={recommendations}
                      lang={lang}
                      reducedMotion={reducedMotion}
                      onNavigate={handleNavigate}
                    />
                  )}

                  {activeNav === 'profile' && (
                    <HealthProfileView
                      profile={profile}
                      lang={lang}
                      onSaved={(updated) => {
                        setProfile(updated);
                        setLang(updated.preferredLanguage);
                      }}
                    />
                  )}

                  {activeNav === 'screening' && (
                    <ScreeningView
                      profile={profile}
                      lang={lang}
                      onGoToProfile={() => handleNavigate('profile')}
                    />
                  )}

                  {activeNav === 'analysis' && (
                    <ReportAnalysisView
                      reports={reports}
                      selectedReportId={selectedReportId}
                      onSelectReport={(id) => setSelectedReportId(id)}
                      onReportCreated={(rep) => {
                        setReports((prev) => [rep, ...prev]);
                        setSelectedReportId(rep.id);
                      }}
                      onReportDeleted={(id) => {
                        setReports((prev) => {
                          const next = prev.filter((r) => r.id !== id);
                          if (selectedReportId === id) {
                            setSelectedReportId(next[0]?.id || null);
                          }
                          return next;
                        });
                      }}
                      onRawTextUpdated={(id, rawText) => {
                        setReports((prev) =>
                          prev.map((r) => (r.id === id ? { ...r, rawText } : r))
                        );
                      }}
                      onOpenExplanation={(id) => handleNavigate('explanation', id)}
                      lang={lang}
                      reducedMotion={reducedMotion}
                    />
                  )}

                  {activeNav === 'explanation' && (
                    <AIExplanationView
                      reports={reports}
                      selectedReportId={selectedReportId}
                      onSelectReport={(id) => setSelectedReportId(id)}
                      profile={profile}
                      lang={lang}
                      onChangeLang={handleChangeLang}
                      onGoToUpload={() => handleNavigate('analysis')}
                    />
                  )}

                  {activeNav === 'monitoring' && (
                    <HealthMonitoringView
                      reports={reports}
                      lang={lang}
                      onGoToUpload={() => handleNavigate('analysis')}
                    />
                  )}

                  {activeNav === 'tracking' && (
                    <HealthTrackingView
                      reports={reports}
                      lang={lang}
                      onGoToUpload={() => handleNavigate('analysis')}
                    />
                  )}

                  {activeNav === 'recommendations' && (
                    <RecommendationsView
                      recommendations={recommendations}
                      onUpdated={(list) => setRecommendations(list)}
                      lang={lang}
                    />
                  )}

                  {activeNav === 'settings' && (
                    <SettingsView
                      user={user}
                      reports={reports}
                      lang={lang}
                      reducedMotion={reducedMotion}
                      onChangeLang={handleChangeLang}
                      onToggleReducedMotion={setReducedMotion}
                      onReportDeleted={(id) => {
                        setReports((prev) => {
                          const next = prev.filter((r) => r.id !== id);
                          if (selectedReportId === id) {
                            setSelectedReportId(next[0]?.id || null);
                          }
                          return next;
                        });
                      }}
                      onAccountDeleted={() => {
                        setUser(null);
                        setProfile(null);
                        setReports([]);
                        setRecommendations([]);
                        setSelectedReportId(null);
                        setScreen('landing');
                      }}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>
        </div>
      )}
    </MotionConfig>
  );
}
