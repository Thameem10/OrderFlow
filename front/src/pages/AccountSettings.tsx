import { useState, useEffect } from 'react';
import { Globe, Shield } from 'lucide-react';
import { Layout } from '../components/Layout';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';


export function AccountSettings() {
  const { success, error } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [notifications, setNotifications] = useState({
    emailAlerts: true,
    orderUpdates: true,
    paymentAlerts: true,
    systemAlerts: false,
    weeklyReport: true,
    marketingEmails: false,
  });

  const [preferences, setPreferences] = useState({
    darkMode: false,
    compactView: false,
    autoRefresh: true,
    soundAlerts: false,
  });

  const { user, logout } = useAuth();
  const [language, setLanguage] = useState('en');
  const [timezone, setTimezone] = useState('Asia/Singapore');
  const [dateFormat, setDateFormat] = useState('DD/MM/YYYY');
  const [currency, setCurrency] = useState('SGD');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [show2FAModal, setShow2FAModal] = useState(false);
  const [twoFactorStep, setTwoFactorStep] = useState<'setup' | 'verify' | 'disable'>('setup');
  const [qrCode, setQrCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [secret, setSecret] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await api.auth.me() as any;
      console.log(data);
      if (data.settings) {
        const settings = data.settings;
        if (settings.notifications) setNotifications(prev => ({ ...prev, ...settings.notifications }));
        if (settings.preferences) setPreferences(prev => ({ ...prev, ...settings.preferences }));
      }
      if (data.language) setLanguage(data.language);
      if (data.timezone) setTimezone(data.timezone);
      if (data.dateFormat) setDateFormat(data.dateFormat);
      if (data.currency) setCurrency(data.currency);
      setTwoFactorEnabled(data.twoFactorEnabled || false);
    } catch (err) {
      error('Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const start2FASetup = async () => {
    try {
      const userparams = { user_id: user?.id, user_email: user?.email };
      const response = await api.auth.twoFactorSetup(userparams);
      if (response.success) {
        setQrCode(response.data.qrCode);
        setBackupCodes(response.data.backupCodes);
        setSecret(response.data.secret);
        setTwoFactorStep('verify');
        setShow2FAModal(true);
      } else if (response.alreadyEnabled) {
        setQrCode('');
        setBackupCodes([]);
        setSecret('');
        setTwoFactorStep('verify');
        setShow2FAModal(true);
      } else {
        error('Failed to start 2FA setup');
      }
    } catch (err: any) {
      error(err.message || 'Failed to start 2FA setup');
    }
  };

  const handleVerify2FA = async () => {
    if (!verificationCode) return;
    setVerifying(true);
    try {
      if (twoFactorStep === 'disable') {
        await api.auth.twoFactorDisable(verificationCode);
        setTwoFactorEnabled(false);
        success('Two-Factor Authentication disabled');
      } else {
        const userparams = { user_id: user?.id, code: verificationCode };
        await api.auth.twoFactorVerifySetup(userparams);
        setTwoFactorEnabled(true);
        success('Two-Factor Authentication enabled. Logging out...');
        setTimeout(() => {
          logout();
        }, 1500);
      }
      setShow2FAModal(false);
      setVerificationCode('');
    } catch (err: any) {
      error(err.message || 'Verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.auth.updateSettings({
        settings: { notifications, preferences },
        language,
        timezone,
        dateFormat,
        currency
      });
      success('Settings updated successfully');
    } catch (err) {
      error('Failed to update settings');
    } finally {
      setSaving(false);
    }
  };


  if (loading) {
    return (
      <Layout title="Account Settings">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-[#4F6AF0] border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Account Settings">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="p-2 bg-blue-50 rounded-lg">
              <Globe className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-gray-900">Regional & Language</h3>
              <p className="text-xs text-gray-500">Customize language, timezone, and formats</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1.5">Language</label>
              <select
                value={language}
                onChange={e => setLanguage(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]/20 focus:border-[#4F6AF0]"
              >
                <option value="en">English</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1.5">Timezone</label>
              <select
                value={timezone}
                onChange={e => setTimezone(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]/20 focus:border-[#4F6AF0]"
              >
                <option value="Asia/Singapore">Asia/Singapore (UTC+8)</option>
                <option value="Asia/Kuala_Lumpur">Asia/Kuala Lumpur (UTC+8)</option>
                <option value="Asia/Bangkok">Asia/Bangkok (UTC+7)</option>
                <option value="Asia/Tokyo">Asia/Tokyo (UTC+9)</option>
                <option value="UTC">UTC (UTC+0)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1.5">Date Format</label>
              <select
                value={dateFormat}
                onChange={e => setDateFormat(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]/20 focus:border-[#4F6AF0]"
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1.5">Currency</label>
              <select
                value={currency}
                onChange={e => setCurrency(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]/20 focus:border-[#4F6AF0]"
              >
                <option value="SGD">SGD - Singapore Dollar</option>
                <option value="MYR">MYR - Malaysian Ringgit</option>
                <option value="USD">USD - US Dollar</option>
                <option value="EUR">EUR - Euro</option>
              </select>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="p-2 bg-red-50 rounded-lg">
              <Shield className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-gray-900">Privacy & Security</h3>
              <p className="text-xs text-gray-500">Manage your account security settings</p>
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl border border-gray-100 bg-gray-50/50">
              <div>
                <p className="text-sm font-medium text-gray-800">Two-Factor Authentication</p>
                <p className="text-xs text-gray-500 mt-0.5">Add an extra layer of security to your account</p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`px-2.5 py-0.5 text-xs font-medium rounded-full ${twoFactorEnabled ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {twoFactorEnabled ? 'Enabled' : 'Not Enabled'}
                </span>
                {twoFactorEnabled ? (
                  <button
                    onClick={() => { setTwoFactorStep('disable'); setShow2FAModal(true); }}
                    className="text-sm font-medium text-red-600 hover:text-red-700 transition-colors"
                  >
                    Disable
                  </button>
                ) : (
                  <button
                    onClick={start2FASetup}
                    className="text-sm font-medium text-[#4F6AF0] hover:text-[#4055CC] transition-colors"
                  >
                    Set up 2FA
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {show2FAModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
              <div className="p-6 border-b border-gray-100">
                <h3 className="text-lg font-bold text-gray-900">
                  {twoFactorStep === 'disable' ? 'Disable Two-Factor Authentication' : 'Set up Two-Factor Authentication'}
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  {twoFactorStep === 'disable'
                    ? 'Enter the 6-digit code from your authenticator app to disable 2FA.'
                    : 'Scan the QR code below and enter the 6-digit verification code.'}
                </p>
              </div>

              <div className="p-6 space-y-6">
                {twoFactorStep === 'verify' && qrCode && (
                  <div className="flex flex-col items-center gap-6">
                    <div className="p-4 bg-white border-2 border-dashed border-gray-200 rounded-2xl">
                      <img src={qrCode} alt="2FA QR Code" className="w-48 h-48" />
                    </div>
                    {/* <div className="w-full space-y-4">
                      <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100">
                        <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider mb-1">Secret Key</p>
                        <p className="text-sm font-mono text-gray-700 break-all">{secret}</p>
                      </div>

                      {backupCodes.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Backup Codes (Save these securely)</p>
                          <div className="grid grid-cols-2 gap-2">
                            {backupCodes.map((code, idx) => (
                              <div key={idx} className="px-2 py-1 text-[11px] font-mono text-gray-600 bg-gray-50 border border-gray-100 rounded">
                                {code}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div> */}
                    <p className="text-xs text-center text-gray-400 max-w-xs">
                      Open your authenticator app (like Google Authenticator or Authy) and scan this QR code or enter the secret key.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Verification Code</label>
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="000000"
                    value={verificationCode}
                    onChange={e => setVerificationCode(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-4 py-3 text-2xl tracking-[0.5em] text-center font-mono border border-gray-200 rounded-xl bg-gray-50 focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]/20 focus:border-[#4F6AF0] transition-all"
                  />
                </div>
              </div>

              <div className="p-6 bg-gray-50 flex items-center gap-3">
                <button
                  onClick={() => setShow2FAModal(false)}
                  className="flex-1 px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleVerify2FA}
                  disabled={verificationCode.length !== 6 || verifying}
                  className="flex-1 px-4 py-2.5 text-sm font-medium text-white bg-[#4F6AF0] rounded-xl hover:bg-[#4055CC] transition-all disabled:opacity-50 shadow-lg shadow-blue-500/20"
                >
                  {verifying ? 'Verifying...' : twoFactorStep === 'disable' ? 'Disable' : 'Enable 2FA'}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3 pb-2">
          {/* <button 
             onClick={loadSettings}
             className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
          >
            Reset Changes
          </button> */}
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#4F6AF0] rounded-xl hover:bg-[#4055CC] transition-colors shadow-sm shadow-blue-500/20 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </Layout>
  );
}
