import React, { useState } from 'react';
import { AppShell } from './components/AppShell';
import { LiveHandRehabMonitor } from './components/LiveHandRehabMonitor';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RecoveryAnalyticsPage, RecoveryGapDetectorPage } from './pages/AnalyticsAndGapPages';
import { AuthPages } from './pages/AuthPages';
import { DoctorDashboardPage, DoctorVerificationPage } from './pages/DoctorPages';
import { ExercisePlanPage } from './pages/ExercisePlanPage';
import { LandingPage } from './pages/LandingPage';
import {
  AiExtractionPreviewPage,
  MedicalDocumentLibraryPage,
  UploadMedicalDocumentPage,
} from './pages/MedicalDocumentPages';
import { MedicineRemindersPage, PainTrackingPage } from './pages/MedicineAndPainPages';
import {
  AppointmentsPage,
  CaregiverDashboardPage,
  DigitalRecoveryPassportPage,
  SettingsPage,
} from './pages/PassportAndCarePages';
import { PatientDashboardPage, PatientProfilePage } from './pages/PatientOverviewPages';
import type { AppPage, FingerExerciseType } from './types/rehab';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h1 className="text-lg font-bold text-slate-900">Something went wrong</h1>
            <p className="text-xs text-slate-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 rounded-lg"
            >
              Reload REHABMATE
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const RehabRouter: React.FC = () => {
  const { user, workspace, loading } = useAuth();
  const [currentPage, setCurrentPage] = useState<AppPage>('landing');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [cameraExerciseType, setCameraExerciseType] = useState<FingerExerciseType>('finger_open_close');
  const [cameraPlanId, setCameraPlanId] = useState<string | undefined>(undefined);
  const [autoStartCamera, setAutoStartCamera] = useState<boolean>(false);

  const handleNavigate = (page: AppPage) => {
    if (page !== 'exercise-monitoring') {
      setAutoStartCamera(false);
    }
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (currentPage === 'landing') {
    return <LandingPage onNavigate={handleNavigate} />;
  }

  if (currentPage === 'login' || currentPage === 'register') {
    return <AuthPages mode={currentPage} onNavigate={handleNavigate} />;
  }

  // Protected route guard
  if (!user) {
    return <AuthPages mode="login" onNavigate={handleNavigate} />;
  }

  // Role-safe page resolution
  let effectivePage: AppPage = currentPage;
  if (user.role === 'caregiver' && ['medical-records', 'upload-document', 'ai-extraction', 'doctor-dashboard', 'doctor-verification', 'exercise-monitoring', 'patient-profile', 'recovery-passport'].includes(currentPage)) {
    effectivePage = 'caregiver-dashboard';
  }
  if (user.role === 'patient' && ['doctor-dashboard', 'doctor-verification'].includes(currentPage)) {
    effectivePage = 'dashboard';
  }
  if (user.role === 'doctor' && ['caregiver-dashboard', 'upload-document', 'patient-profile'].includes(currentPage)) {
    effectivePage = 'doctor-dashboard';
  }

  const renderPage = () => {
    if (!workspace && loading) {
      return (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          Loading REHABMATE recovery workspace...
        </div>
      );
    }

    switch (effectivePage) {
      case 'dashboard':
        return <PatientDashboardPage onNavigate={handleNavigate} />;
      case 'patient-profile':
        return <PatientProfilePage />;
      case 'medical-records':
        return (
          <MedicalDocumentLibraryPage
            onNavigate={handleNavigate}
            selectedDocId={selectedDocId}
            onSelectDocId={setSelectedDocId}
          />
        );
      case 'upload-document':
        return (
          <UploadMedicalDocumentPage
            onNavigate={handleNavigate}
            selectedDocId={selectedDocId}
            onSelectDocId={setSelectedDocId}
          />
        );
      case 'ai-extraction':
        return (
          <AiExtractionPreviewPage
            onNavigate={handleNavigate}
            selectedDocId={selectedDocId}
            onSelectDocId={setSelectedDocId}
          />
        );
      case 'doctor-dashboard':
        return (
          <DoctorDashboardPage
            onNavigate={handleNavigate}
            selectedDocId={selectedDocId}
            onSelectDocId={setSelectedDocId}
          />
        );
      case 'doctor-verification':
        return (
          <DoctorVerificationPage
            onNavigate={handleNavigate}
            selectedDocId={selectedDocId}
            onSelectDocId={setSelectedDocId}
          />
        );
      case 'exercise-plan':
        return (
          <ExercisePlanPage
            onNavigate={handleNavigate}
            onStartCameraForPlan={(type, planId, autoStart) => {
              setCameraExerciseType(type);
              setCameraPlanId(planId);
              setAutoStartCamera(Boolean(autoStart));
              handleNavigate('exercise-monitoring');
            }}
          />
        );
      case 'exercise-monitoring':
        return (
          <LiveHandRehabMonitor
            onNavigate={handleNavigate}
            initialExerciseType={cameraExerciseType}
            initialPlanId={cameraPlanId}
            autoStartOnMount={autoStartCamera}
            onAutoStartConsumed={() => setAutoStartCamera(false)}
          />
        );
      case 'medicine-reminders':
        return <MedicineRemindersPage />;
      case 'pain-tracking':
        return <PainTrackingPage onNavigate={handleNavigate} />;
      case 'recovery-analytics':
        return <RecoveryAnalyticsPage onNavigate={handleNavigate} />;
      case 'recovery-gap-detector':
        return <RecoveryGapDetectorPage />;
      case 'recovery-passport':
        return <DigitalRecoveryPassportPage />;
      case 'caregiver-dashboard':
        return <CaregiverDashboardPage onNavigate={handleNavigate} />;
      case 'appointments':
        return <AppointmentsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <PatientDashboardPage onNavigate={handleNavigate} />;
    }
  };

  return (
    <AppShell currentPage={effectivePage} onNavigate={handleNavigate}>
      {renderPage()}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RehabRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
