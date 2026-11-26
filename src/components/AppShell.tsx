import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  Camera,
  FileCheck2,
  FileText,
  FolderHeart,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Settings,
  ShieldCheck,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage } from '../types/rehab';
import { SmartReminderBanner } from './SmartReminderBanner';

interface AppShellProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ currentPage, onNavigate, children }) => {
  const { user, workspace, selectedPatientId, setSelectedPatientId, logout, apiFetch, refreshWorkspace } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const notifications = workspace?.notifications || [];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const dashboardPage: AppPage =
    user?.role === 'doctor'
      ? 'doctor-dashboard'
      : user?.role === 'caregiver'
      ? 'caregiver-dashboard'
      : 'dashboard';

  // Core 9 sidebar navigation items tailored safely by role
  const navItems: Array<{ id: AppPage; label: string; icon: React.ReactNode; matchPages: AppPage[] }> =
    user?.role === 'doctor'
      ? [
          {
            id: 'doctor-dashboard',
            label: 'Dashboard',
            icon: <LayoutDashboard className="w-4 h-4" />,
            matchPages: ['doctor-dashboard'],
          },
          {
            id: 'doctor-verification',
            label: 'Verification Queue',
            icon: <FileCheck2 className="w-4 h-4" />,
            matchPages: ['doctor-verification', 'medical-records', 'ai-extraction'],
          },
          {
            id: 'exercise-plan',
            label: 'Exercise Plans',
            icon: <Camera className="w-4 h-4" />,
            matchPages: ['exercise-plan', 'exercise-monitoring'],
          },
          {
            id: 'medicine-reminders',
            label: 'Prescriptions',
            icon: <Pill className="w-4 h-4" />,
            matchPages: ['medicine-reminders'],
          },
          {
            id: 'pain-tracking',
            label: 'Pain Reports',
            icon: <HeartPulse className="w-4 h-4" />,
            matchPages: ['pain-tracking'],
          },
          {
            id: 'recovery-analytics',
            label: 'Recovery Analytics',
            icon: <BarChart3 className="w-4 h-4" />,
            matchPages: ['recovery-analytics', 'recovery-gap-detector'],
          },
          {
            id: 'recovery-passport',
            label: 'Recovery Passport',
            icon: <FolderHeart className="w-4 h-4" />,
            matchPages: ['recovery-passport'],
          },
          {
            id: 'appointments',
            label: 'Appointments',
            icon: <Calendar className="w-4 h-4" />,
            matchPages: ['appointments'],
          },
          {
            id: 'settings',
            label: 'Settings',
            icon: <Settings className="w-4 h-4" />,
            matchPages: ['settings'],
          },
        ]
      : user?.role === 'caregiver'
      ? [
          {
            id: 'caregiver-dashboard',
            label: 'Dashboard',
            icon: <Users className="w-4 h-4" />,
            matchPages: ['caregiver-dashboard'],
          },
          {
            id: 'exercise-plan',
            label: 'Exercise Progress',
            icon: <Camera className="w-4 h-4" />,
            matchPages: ['exercise-plan'],
          },
          {
            id: 'medicine-reminders',
            label: 'Medicine Status',
            icon: <Pill className="w-4 h-4" />,
            matchPages: ['medicine-reminders'],
          },
          {
            id: 'pain-tracking',
            label: 'Pain Alerts',
            icon: <HeartPulse className="w-4 h-4" />,
            matchPages: ['pain-tracking'],
          },
          {
            id: 'recovery-analytics',
            label: 'Recovery Analytics',
            icon: <BarChart3 className="w-4 h-4" />,
            matchPages: ['recovery-analytics'],
          },
          {
            id: 'appointments',
            label: 'Appointments',
            icon: <Calendar className="w-4 h-4" />,
            matchPages: ['appointments'],
          },
          {
            id: 'settings',
            label: 'Settings',
            icon: <Settings className="w-4 h-4" />,
            matchPages: ['settings'],
          },
        ]
      : [
          {
            id: 'dashboard',
            label: 'Dashboard',
            icon: <LayoutDashboard className="w-4 h-4" />,
            matchPages: ['dashboard', 'patient-profile'],
          },
          {
            id: 'medical-records',
            label: 'My Medical Records',
            icon: <FileText className="w-4 h-4" />,
            matchPages: ['medical-records', 'upload-document', 'ai-extraction'],
          },
          {
            id: 'exercise-monitoring',
            label: 'Exercise Monitoring',
            icon: <Camera className="w-4 h-4" />,
            matchPages: ['exercise-monitoring', 'exercise-plan'],
          },
          {
            id: 'medicine-reminders',
            label: 'Medicine Reminders',
            icon: <Pill className="w-4 h-4" />,
            matchPages: ['medicine-reminders'],
          },
          {
            id: 'pain-tracking',
            label: 'Pain Tracking',
            icon: <HeartPulse className="w-4 h-4" />,
            matchPages: ['pain-tracking'],
          },
          {
            id: 'recovery-analytics',
            label: 'Recovery Analytics',
            icon: <BarChart3 className="w-4 h-4" />,
            matchPages: ['recovery-analytics', 'recovery-gap-detector'],
          },
          {
            id: 'recovery-passport',
            label: 'Digital Recovery Passport',
            icon: <FolderHeart className="w-4 h-4" />,
            matchPages: ['recovery-passport'],
          },
          {
            id: 'appointments',
            label: 'Appointments',
            icon: <Calendar className="w-4 h-4" />,
            matchPages: ['appointments'],
          },
          {
            id: 'settings',
            label: 'Settings',
            icon: <Settings className="w-4 h-4" />,
            matchPages: ['settings', 'patient-profile'],
          },
        ];

  const handleMarkAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      await refreshWorkspace();
    } catch {
      // ignore silently
    }
  };

  const handleNavClick = (page: AppPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
        <button
          type="button"
          onClick={() => handleNavClick(dashboardPage)}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </span>
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            REHABMATE
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Doctor Assigned Patient Selector */}
      {user?.role === 'doctor' && workspace?.assignedPatients && workspace.assignedPatients.length > 0 && (
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Assigned Patient
          </label>
          <select
            value={selectedPatientId || workspace.patientProfile?.id || ''}
            onChange={(e) => setSelectedPatientId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-900"
          >
            {workspace.assignedPatients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} ({p.patientCode})
              </option>
            ))}
          </select>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const isActive = item.matchPages.includes(currentPage);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <span className={isActive ? 'text-teal-700' : 'text-slate-400'}>{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-3">
        {user?.role === 'patient' && (
          <button
            type="button"
            onClick={() => handleNavClick('patient-profile')}
            className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-slate-50 text-left transition-colors"
          >
            <UserCircle2 className="w-8 h-8 text-teal-700 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">{user.fullName}</div>
              <div className="text-[11px] text-slate-500 truncate">
                {workspace?.patientProfile?.patientCode || 'Patient Profile'}
              </div>
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            logout();
            onNavigate('landing');
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50/70 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-semibold text-slate-900 capitalize">{user?.role} Portal</span>
              <span aria-hidden="true">/</span>
              <span className="truncate capitalize">{currentPage.replace(/-/g, ' ')}</span>
              {workspace?.patientProfile?.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-teal-700 font-medium truncate">
                    Fictional Demo Sandbox ({workspace.patientProfile.patientCode})
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            {user?.role === 'patient' && (
              <button
                type="button"
                onClick={() => onNavigate('exercise-monitoring')}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5" />
                Start Exercise Camera
              </button>
            )}

            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-teal-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 max-w-[90vw] bg-white border border-slate-200 rounded-xl shadow-lg z-40 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">Notifications</span>
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-[11px] font-medium text-teal-700 hover:underline"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {notifications.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">No notifications yet.</div>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          if (n.linkPage) onNavigate(n.linkPage);
                        }}
                        className={`w-full text-left p-3.5 hover:bg-slate-50 transition-colors ${
                          n.read ? 'opacity-70' : 'bg-teal-50/40'
                        }`}
                      >
                        <div className="text-xs font-semibold text-slate-900">{n.title}</div>
                        <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                        <div className="text-[11px] text-slate-400 mt-1">
                          {new Date(n.createdAt).toLocaleDateString()}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Demo Disclaimer Ribbon (when demo patient active) */}
        {workspace?.patientProfile?.isDemo && (
          <div className="bg-teal-50 border-b border-teal-200 px-4 sm:px-6 py-2 flex items-center justify-between gap-4 text-xs text-teal-900">
            <div className="flex items-center gap-2 font-medium">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
              <span>FICTIONAL HACKATHON DEMO DATA – NOT A REAL MEDICAL RECORD OR PRESCRIPTION.</span>
            </div>
            <span className="hidden md:inline text-teal-700 font-mono-tabular">
              Patient ID: {workspace.patientProfile.patientCode}
            </span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <SmartReminderBanner />
          {children}
        </main>
      </div>
    </div>
  );
};
