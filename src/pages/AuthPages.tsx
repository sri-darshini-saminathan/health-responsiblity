import React, { useState } from 'react';
import { Activity, ArrowLeft, CheckCircle2, KeyRound, MailCheck, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage, UserRole } from '../types/rehab';

interface AuthPagesProps {
  mode: 'login' | 'register';
  onNavigate: (page: AppPage) => void;
}

export const AuthPages: React.FC<AuthPagesProps> = ({ mode, onNavigate }) => {
  const { login, register, demoLogin, verifyEmail, apiFetch } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('patient');
  const [age, setAge] = useState<number>(28);
  const [phone, setPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'ta'>('en');
  const [specialty, setSpecialty] = useState('Hand & Upper Limb Physiotherapy');
  const [relationship, setRelationship] = useState('Family Caregiver');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);

  const [pendingVerificationCode, setPendingVerificationCode] = useState<string | null>(null);
  const [enteredCode, setEnteredCode] = useState('');

  const routeForRole = (r: UserRole): AppPage =>
    r === 'doctor' ? 'doctor-dashboard' : r === 'caregiver' ? 'caregiver-dashboard' : 'dashboard';

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const signedIn = await login(email, password);
      onNavigate(routeForRole(signedIn.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await register({
        email,
        password,
        fullName,
        role,
        age,
        phone,
        preferredLanguage,
        specialty,
        relationship,
      });
      if (res.verificationCodePreview) {
        setPendingVerificationCode(res.verificationCodePreview);
        setEnteredCode(res.verificationCodePreview);
      } else {
        onNavigate(routeForRole(res.user.role));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await verifyEmail(enteredCode);
      onNavigate(routeForRole(role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setForgotMessage(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail, newPassword: forgotNewPassword || undefined }),
      });
      setForgotMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    }
  };

  const handleDemo = async (demoRole: UserRole) => {
    setError(null);
    setSubmitting(true);
    try {
      const u = await demoLogin(demoRole);
      onNavigate(routeForRole(u.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open demo account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-xl w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to REHABMATE Home
          </button>
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <span className="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </span>
            REHABMATE
          </div>
        </div>

        {/* Email Verification Step after Registration */}
        {pendingVerificationCode ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3">
              <MailCheck className="w-6 h-6 text-teal-600" />
              <div>
                <h1 className="text-xl font-bold text-slate-900">Verify Your Email Address</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Account created! Confirm your verification code to activate protected access.
                </p>
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900">
              Preview verification code (local server mode):{' '}
              <span className="font-mono-tabular font-bold">{pendingVerificationCode}</span>
            </div>
            <form onSubmit={handleVerifyEmailSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Verification Code
                </label>
                <input
                  type="text"
                  value={enteredCode}
                  onChange={(e) => setEnteredCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                />
              </div>
              {error && <div className="text-xs text-red-600">{error}</div>}
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors"
                >
                  {submitting ? 'Verifying...' : 'Verify & Open Dashboard'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(routeForRole(role))}
                  className="px-4 py-2.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Verify Later
                </button>
              </div>
            </form>
          </div>
        ) : showForgot ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3">
              <KeyRound className="w-6 h-6 text-teal-600" />
              <div>
                <h1 className="text-xl font-bold text-slate-900">Reset Account Password</h1>
                <p className="text-xs text-slate-500">Enter your registered email and new password.</p>
              </div>
            </div>

            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Registered Email</label>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">New Password (min 8 chars)</label>
                <input
                  type="password"
                  minLength={8}
                  required
                  value={forgotNewPassword}
                  onChange={(e) => setForgotNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              {error && <div className="text-xs text-red-600">{error}</div>}
              {forgotMessage && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{forgotMessage}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                >
                  Update Password
                </button>
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="text-xs font-medium text-teal-700 hover:underline"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  {mode === 'login' ? 'Sign In to REHABMATE' : 'Create Your Recovery Account'}
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  {mode === 'login'
                    ? 'Access your role-protected rehabilitation dashboard.'
                    : 'Choose your role to personalize medical records, verification, or caregiver monitoring.'}
                </p>
              </div>
            </div>

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-700">Password</label>
                    <button
                      type="button"
                      onClick={() => setShowForgot(true)}
                      className="text-xs font-medium text-teal-700 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                {error && <div className="text-xs text-red-600">{error}</div>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors disabled:opacity-60"
                >
                  {submitting ? 'Signing In...' : 'Sign In'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Account Role</label>
                  <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-xl">
                    {(['patient', 'doctor', 'caregiver'] as UserRole[]).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors capitalize ${
                          role === r ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {r === 'doctor' ? 'Doctor / Physio' : r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full legal name"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Password (min 8 chars)
                    </label>
                    <input
                      type="password"
                      minLength={8}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98..."
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                {role === 'patient' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Age</label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={age}
                        onChange={(e) => setAge(Number(e.target.value) || 28)}
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Preferred Language
                      </label>
                      <select
                        value={preferredLanguage}
                        onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'ta')}
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="en">English</option>
                        <option value="ta">Tamil (தமிழ்)</option>
                      </select>
                    </div>
                  </div>
                )}

                {role === 'doctor' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Clinical Specialty
                    </label>
                    <input
                      type="text"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                )}

                {role === 'caregiver' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Relationship to Patient
                    </label>
                    <input
                      type="text"
                      value={relationship}
                      onChange={(e) => setRelationship(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                )}

                {error && <div className="text-xs text-red-600">{error}</div>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors disabled:opacity-60"
                >
                  {submitting ? 'Creating Account...' : 'Register Account'}
                </button>
              </form>
            )}

            <div className="text-center text-xs text-slate-600">
              {mode === 'login' ? (
                <>
                  Need a recovery account?{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('register')}
                    className="font-semibold text-teal-700 hover:underline"
                  >
                    Register here
                  </button>
                </>
              ) : (
                <>
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('login')}
                    className="font-semibold text-teal-700 hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>

            {/* Fictional Demo Accounts */}
            <div className="pt-5 border-t border-slate-200 space-y-3">
              <div className="text-xs font-semibold text-slate-800">
                Fictional Hackathon Demo Accounts (1-Click Exploration)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleDemo('patient')}
                  disabled={submitting}
                  className="p-2.5 text-left rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100 transition-colors"
                >
                  <div className="text-xs font-bold text-teal-900">Patient Demo</div>
                  <div className="text-[11px] text-teal-700 truncate">Ananya Kumar · RH-DEMO-001</div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDemo('doctor')}
                  disabled={submitting}
                  className="p-2.5 text-left rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors"
                >
                  <div className="text-xs font-bold text-slate-900">Doctor Demo</div>
                  <div className="text-[11px] text-slate-600 truncate">Dr. Kavitha Raman (Fictional)</div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDemo('caregiver')}
                  disabled={submitting}
                  className="p-2.5 text-left rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors"
                >
                  <div className="text-xs font-bold text-slate-900">Caregiver Demo</div>
                  <div className="text-[11px] text-slate-600 truncate">Priya Kumar (Fictional)</div>
                </button>
              </div>
              <div className="flex items-start gap-2 text-[11px] text-slate-500">
                <ShieldAlert className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  Note: Firebase provisioning was declined; accounts and recovery logs persist in the local Express server store.
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
