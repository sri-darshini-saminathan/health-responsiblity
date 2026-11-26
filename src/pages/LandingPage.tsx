import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Camera,
  CheckCircle2,
  FileCheck2,
  FileText,
  HeartHandshake,
  Lock,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage, UserRole } from '../types/rehab';

interface LandingPageProps {
  onNavigate: (page: AppPage) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const { demoLogin } = useAuth();
  const [demoLoading, setDemoLoading] = useState<UserRole | null>(null);
  const [contactForm, setContactForm] = useState({ name: '', email: '', role: 'Patient', message: '' });
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const handleQuickDemo = async (role: UserRole) => {
    setDemoLoading(role);
    try {
      await demoLogin(role);
      onNavigate(
        role === 'doctor'
          ? 'doctor-dashboard'
          : role === 'caregiver'
          ? 'caregiver-dashboard'
          : 'dashboard'
      );
    } finally {
      setDemoLoading(null);
    }
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    if (!contactForm.name.trim() || !contactForm.email.includes('@') || !contactForm.message.trim()) {
      setContactError('Please enter your name, a valid email address, and your inquiry.');
      return;
    }
    setContactSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </span>
            <span>REHABMATE</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#how-it-works" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#features" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#roles" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Care Network
            </a>
            <a href="#security" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
            <a href="#contact" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-semibold text-teal-700 tracking-tight">
              Your Recovery, Guided. Your Progress, Monitored.
            </p>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.08] [text-wrap:balance]">
              Recover Smarter. Rehabilitate Better. Stay Connected.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              An intelligent recovery companion connecting patients, healthcare professionals and caregivers through medical document intelligence, real-time rehabilitation monitoring and personalized recovery tracking.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Create Recovery Account
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                Log In
              </button>
            </div>

            {/* Fictional Sandbox Quick Launch */}
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <div className="text-xs font-medium text-slate-500">
                Try the interactive demo sandbox (Fictional Hackathon Data — Ananya Kumar, RH-DEMO-001)
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickDemo('patient')}
                  disabled={demoLoading !== null}
                  className="px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {demoLoading === 'patient' ? 'Opening...' : 'Launch Patient Demo'}
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickDemo('doctor')}
                  disabled={demoLoading !== null}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {demoLoading === 'doctor' ? 'Opening...' : 'Launch Doctor Demo'}
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickDemo('caregiver')}
                  disabled={demoLoading !== null}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {demoLoading === 'caregiver' ? 'Opening...' : 'Launch Caregiver Demo'}
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 relative">
              <img
                src="/src/assets/images/hero_rehab_recovery_1795673790109.jpg"
                alt="Patient performing guided hand rehabilitation exercises at home in front of a laptop"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-Column Recovery Workflow Strip */}
        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-200 pt-8">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-mono-tabular text-teal-700 font-semibold">01 · DOCUMENT OCR</div>
            <div className="text-sm font-bold text-slate-900 mt-1">Upload Discharge Records</div>
            <p className="text-xs text-slate-600 mt-1">PDF, JPG, and PNG hospital notes parsed without inventing instructions.</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-mono-tabular text-teal-700 font-semibold">02 · CLINICIAN GATE</div>
            <div className="text-sm font-bold text-slate-900 mt-1">Doctor Verification First</div>
            <p className="text-xs text-slate-600 mt-1">Physiotherapists review, edit, and approve plans before activation.</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-mono-tabular text-teal-700 font-semibold">03 · MEDIAPIPE VISION</div>
            <div className="text-sm font-bold text-slate-900 mt-1">21-Landmark Hand Tracking</div>
            <p className="text-xs text-slate-600 mt-1">Live webcam skeleton tracking counts valid finger exercise cycles.</p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-mono-tabular text-teal-700 font-semibold">04 · LONGITUDINAL CARE</div>
            <div className="text-sm font-bold text-slate-900 mt-1">Digital Recovery Passport</div>
            <p className="text-xs text-slate-600 mt-1">Unified timeline of sessions, pain trends, and PDF exports.</p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="bg-slate-50 border-y border-slate-200 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              How Post-Hospital Recovery Works Safely
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Every rehabilitation plan moves through a clinician-verified safety chain from hospital discharge to guided home practice.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                num: '01. Upload Hospital Documents',
                desc: 'Patients upload prescriptions, physiotherapy notes, or discharge summaries in PDF, JPG, or PNG formats.',
              },
              {
                num: '02. Structured AI Extraction',
                desc: 'Gemini reads visible text strictly as written and flags any uncertain values as Doctor Verification Required.',
              },
              {
                num: '03. Clinician Approval',
                desc: 'Assigned doctors or physiotherapists inspect the original document beside extracted text and approve the plan.',
              },
              {
                num: '04. Guided Home Monitoring',
                desc: 'Patients perform verified exercises on live webcam, confirm medicines, log pain, and export their Recovery Passport.',
              },
            ].map((step) => (
              <div key={step.num} className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
                <h3 className="text-base font-bold text-slate-900">{step.num}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Asymmetric Capabilities Showcase */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20 space-y-10">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Built for Real Rehabilitation Workflows
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mt-2">
            No simulated camera loops or guessed prescriptions. Real document parsing, real MediaPipe landmark geometry, and transparent tracking.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-slate-100">
              <img
                src="/src/assets/images/feature_ai_documents_1795673789430.jpg"
                alt="Digital tablet displaying structured physiotherapy schedule alongside hospital discharge documents"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 space-y-2 flex-1">
              <div className="flex items-center gap-2 text-teal-700 text-xs font-semibold">
                <FileText className="w-4 h-4" />
                Document Intelligence & Tamil/English Simplifier
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Side-by-Side Original & Extracted Review
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Clinicians view the exact uploaded file beside structured exercise repetitions and precautions. Once approved, patients can read verified instructions in simple English or Tamil.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <Camera className="w-6 h-6 text-teal-600" />
              <h3 className="text-base font-bold text-slate-900">4 Live Finger Rehab Modes</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Finger Open & Close, Finger Spreading & Closing, Thumb-to-Fingertip Touch, and Individual Finger Bending with real 21-point hand skeleton rendering.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              <h3 className="text-base font-bold text-slate-900">Pain Safety & Gap Detector</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Exercises pause immediately when pain or swelling is reported. Missed sessions collect patient reasons and suggest realistic reminder times.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <FileCheck2 className="w-6 h-6 text-teal-600" />
              <h3 className="text-base font-bold text-slate-900">Medicine Confirmations</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Patients track Taken, Missed, or Skipped doses strictly from doctor-verified prescriptions without automated dosage changes.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <ShieldCheck className="w-6 h-6 text-slate-800" />
              <h3 className="text-base font-bold text-slate-900">Digital Recovery Passport PDF</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Searchable recovery timeline combining records, clinician approvals, exercise repetitions, and pain trends—exportable as a clean PDF.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits by Role */}
      <section id="roles" className="bg-slate-900 text-white py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Dedicated Workspaces for Every Member of the Care Team
            </h2>
            <p className="text-sm sm:text-base text-slate-300 mt-2">
              Role-isolated dashboards ensure each participant sees only the tools and records authorized for their care responsibilities.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-slate-800/70 border border-slate-700 rounded-2xl p-6 space-y-4">
              <UserCheck className="w-6 h-6 text-teal-400" />
              <h3 className="text-lg font-bold">For Patients</h3>
              <ul className="space-y-2 text-sm text-slate-300">
                <li>• Clear daily schedule of doctor-approved exercises</li>
                <li>• Live webcam 21-landmark hand feedback & rep counter</li>
                <li>• Plain-language English & Tamil instruction simplifier</li>
                <li>• Instant pain reporting that prioritizes safety</li>
              </ul>
            </div>

            <div className="bg-slate-800/70 border border-slate-700 rounded-2xl p-6 space-y-4">
              <Stethoscope className="w-6 h-6 text-emerald-400" />
              <h3 className="text-lg font-bold">For Doctors & Physiotherapists</h3>
              <ul className="space-y-2 text-sm text-slate-300">
                <li>• Pending queue of patient-uploaded records & AI extractions</li>
                <li>• Full edit, OCR correction, approve, or reject controls</li>
                <li>• Visibility into pain alerts, missed sessions, & rep history</li>
                <li>• Complete revision audit trail with timestamps</li>
              </ul>
            </div>

            <div className="bg-slate-800/70 border border-slate-700 rounded-2xl p-6 space-y-4">
              <HeartHandshake className="w-6 h-6 text-teal-300" />
              <h3 className="text-lg font-bold">For Caregivers</h3>
              <ul className="space-y-2 text-sm text-slate-300">
                <li>• Patient-authorized view of daily exercise adherence</li>
                <li>• Timely alerts for elevated pain or missed doses</li>
                <li>• Upcoming appointment reminders & prep checklists</li>
                <li>• Read-only safeguards prevent accidental plan edits</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Security & Privacy */}
      <section id="security" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex items-center gap-2 text-teal-700 text-xs font-semibold">
              <Lock className="w-4 h-4" />
              Clinical Safety & Access Safeguards
            </div>
            <h2 className="text-2xl font-bold text-slate-900">
              Clinician-Gated Instructions & Strict Role Boundaries
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              REHABMATE never diagnoses conditions, invents prescriptions, or activates unverified exercises. Extracted document fields stay locked until an assigned clinician approves them, caregiver access is strictly read-only and revocable by the patient, and server-side API keys never leave the backend.
            </p>
          </div>
          <div className="lg:col-span-4 flex lg:justify-end">
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="px-5 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap"
            >
              Start Guided Setup
            </button>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="border-t border-slate-200 bg-white py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Contact & Clinical Onboarding</h2>
            <p className="text-sm text-slate-600 mt-1">
              Questions about integrating REHABMATE for post-discharge rehabilitation monitoring? Send us a message.
            </p>
          </div>

          {contactSubmitted ? (
            <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
              Thank you, {contactForm.name}. Your inquiry has been recorded for our clinical onboarding team.
            </div>
          ) : (
            <form onSubmit={handleContactSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={contactForm.name}
                  onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="Your name"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
                <input
                  type="email"
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="you@clinic.org"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Message</label>
                <textarea
                  rows={3}
                  value={contactForm.message}
                  onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  placeholder="Tell us about your rehabilitation workflow..."
                />
              </div>
              {contactError && <div className="sm:col-span-2 text-xs text-red-600">{contactError}</div>}
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors"
                >
                  Send Inquiry
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-slate-50 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="font-semibold text-slate-800">
            REHABMATE · Your Recovery, Guided. Your Progress, Monitored.
          </div>
          <div>Post-hospital rehabilitation companion · Not a substitute for licensed clinical care.</div>
        </div>
      </footer>
    </div>
  );
};
