import { useState, useEffect, FormEvent } from 'react';
import { Layout } from '../components/Layout';
import { Building2, Save, Truck, Upload, X } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import { getImageUrl } from '../utils/format';

interface DeliveryProviderType {
  id: number;
  name: string;
  displayName: string;
  type: string;
  apiKey: string | null;
  enabled: boolean;
  settings: any;
}

interface CompanySettingsType {
  id: string;
  company_name: string;
  company_logo_url: string;
  address_line1: string;
  address_line2: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  gst_number: string;
  phone: string;
  email: string;
  website: string;
  currency: string;
  timezone: string;

  // Delivery Settings (General)
  default_delivery_provider_id?: number;
  max_delivery_distance_km?: number;
  default_delivery_fee?: number;
  free_delivery_threshold?: number;

  // Notification Settings
  email_order_confirmation?: boolean;
  email_refund_notification?: boolean;
  email_delivery_update?: boolean;
  sms_order_confirmation?: boolean;
  sms_delivery_update?: boolean;
  admin_alert_email?: string;
  low_stock_threshold?: number;
  low_stock_alert_enabled?: boolean;
  gst_percentage?: string;
}

interface DeliveryConfig {
  defaultProviderId: string;
  maxDeliveryDistanceKm: string;
  defaultDeliveryFee: string;
  freeDeliveryThreshold: string;
}

interface NotificationConfig {
  emailOrderConfirmation: boolean;
  emailRefundNotification: boolean;
  emailDeliveryUpdate: boolean;
  smsOrderConfirmation: boolean;
  smsDeliveryUpdate: boolean;
  adminAlertEmail: string;
  lowStockThreshold: string;
  lowStockAlertEnabled: boolean;
}

export function CompanySettings() {
  const [activeTab, setActiveTab] = useState<'company' | 'delivery' | 'notifications'>('company');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [providers, setProviders] = useState<DeliveryProviderType[]>([]);
  const { success, error } = useToast();
  const { refreshSettings } = useSettings();
  const [deliveryConfig, setDeliveryConfig] = useState<DeliveryConfig>({
    defaultProviderId: '',
    maxDeliveryDistanceKm: '20',
    defaultDeliveryFee: '3.50',
    freeDeliveryThreshold: '80',
  });
  const [notifConfig, setNotifConfig] = useState<NotificationConfig>({
    emailOrderConfirmation: true,
    emailRefundNotification: true,
    emailDeliveryUpdate: true,
    smsOrderConfirmation: false,
    smsDeliveryUpdate: false,
    adminAlertEmail: '',
    lowStockThreshold: '10',
    lowStockAlertEnabled: true,
  });
  const [formData, setFormData] = useState<CompanySettingsType>({
    id: '',
    company_name: '',
    company_logo_url: '',
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    postal_code: '',
    country: '',
    gst_number: '',
    phone: '',
    email: '',
    website: '',
    currency: 'SGD',
    timezone: 'Asia/Singapore',
    gst_percentage: ''
  });

  useEffect(() => {
    loadCompanySettings();
  }, []);

  const loadCompanySettings = async () => {
    setLoading(true);
    try {
      const [settingsData, providersData] = await Promise.all([
        api.companySettings.get(),
        api.deliveryProviders.list()
      ]);

      setFormData(settingsData as CompanySettingsType);
      setProviders(providersData as DeliveryProviderType[]);

      const data = settingsData as any;
      // Populate delivery config
      setDeliveryConfig({
        defaultProviderId: String(data.default_delivery_provider_id ?? ''),
        maxDeliveryDistanceKm: String(data.max_delivery_distance_km ?? '20'),
        defaultDeliveryFee: String(data.default_delivery_fee ?? '3.50'),
        freeDeliveryThreshold: String(data.free_delivery_threshold ?? '80'),
      });

      // Populate notification config
      setNotifConfig({
        emailOrderConfirmation: data.email_order_confirmation !== false,
        emailRefundNotification: data.email_refund_notification !== false,
        emailDeliveryUpdate: data.email_delivery_update !== false,
        smsOrderConfirmation: !!data.sms_order_confirmation,
        smsDeliveryUpdate: !!data.sms_delivery_update,
        adminAlertEmail: data.admin_alert_email || '',
        lowStockThreshold: String(data.low_stock_threshold ?? '10'),
        lowStockAlertEnabled: data.low_stock_alert_enabled !== false,
      });
    } catch {
      error('Failed to load company settings');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      error('Logo image size must be less than 5MB');
      return;
    }

    setLogoFile(file);

    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData(prev => ({
        ...prev,
        company_logo_url: reader.result as string
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let finalUrl = formData.company_logo_url;
      if (logoFile) {
        const uploadRes = await api.upload.company(logoFile);
        finalUrl = uploadRes.path;
      }
      await api.companySettings.update({
        ...formData,
        company_logo_url: finalUrl,
      });
      setLogoFile(null);
      
      // Update form data so preview uses the real URL
      setFormData(prev => ({ ...prev, company_logo_url: finalUrl }));
      
      success('Company settings updated successfully');
      refreshSettings();
    } catch {
      error('Failed to update company settings');
    } finally {
      setSaving(false);
    }
  };

  const handleDeliverySave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // Update general delivery settings
      await api.companySettings.update({
        default_delivery_provider_id: deliveryConfig.defaultProviderId,
        max_delivery_distance_km: deliveryConfig.maxDeliveryDistanceKm,
        default_delivery_fee: deliveryConfig.defaultDeliveryFee,
        free_delivery_threshold: deliveryConfig.freeDeliveryThreshold,
      });

      // Update each provider
      await Promise.all(providers.map(provider =>
        api.deliveryProviders.update(provider.id, {
          enabled: provider.enabled,
          api_key: provider.apiKey,
          settings: provider.settings
        })
      ));

      success('Delivery settings updated successfully');
    } catch {
      error('Failed to update delivery settings');
    } finally {
      setSaving(false);
    }
  };

  const handleNotifSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.companySettings.update({
        email_order_confirmation: notifConfig.emailOrderConfirmation,
        email_refund_notification: notifConfig.emailRefundNotification,
        email_delivery_update: notifConfig.emailDeliveryUpdate,
        sms_order_confirmation: notifConfig.smsOrderConfirmation,
        sms_delivery_update: notifConfig.smsDeliveryUpdate,
        admin_alert_email: notifConfig.adminAlertEmail,
        low_stock_threshold: notifConfig.lowStockThreshold,
        low_stock_alert_enabled: notifConfig.lowStockAlertEnabled,
      });
      success('Notification settings updated successfully');
    } catch {
      error('Failed to update notification settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Layout title="Company Settings">
        <div className="p-6">
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Company Settings">
      <div className="p-6">
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-2">
            <Building2 className="h-8 w-8 text-blue-600" />
            <h1 className="text-2xl font-semibold text-gray-900">Company Settings</h1>
          </div>
          <p className="text-gray-600">Manage your company information and preferences</p>
        </div>

        <div className="flex gap-2 mb-6">
          {([
            { key: 'company', label: 'Company', icon: Building2 },
            { key: 'delivery', label: 'Delivery', icon: Truck },
            // { key: 'notifications', label: 'Notifications', icon: Bell },
          ] as const).map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === key ? 'bg-blue-600 text-white shadow-sm' : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-200'
                }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'company' && (
          <form onSubmit={handleSubmit}>
            <div className="bg-white rounded-lg shadow-sm">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900">Company Information</h2>
                <p className="text-sm text-gray-600 mt-1">Basic information about your company</p>
              </div>

              <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Company Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="company_name"
                      value={formData.company_name}
                      onChange={handleChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Enter company name"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Company Logo
                    </label>
                    <div className="flex items-center gap-4">
                      {formData.company_logo_url ? (
                        <div className="relative group">
                          <img
                            src={getImageUrl(formData.company_logo_url)}
                            alt="Company Logo"
                            className="h-24 w-24 object-contain border border-gray-200 rounded-lg p-2 bg-gray-50"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setFormData(prev => ({ ...prev, company_logo_url: '' }));
                              setLogoFile(null);
                            }}
                            className="absolute -top-2 -right-2 bg-red-100 text-red-600 rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm border border-red-200"
                            title="Remove logo"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <label className="h-24 w-24 border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center bg-gray-50 cursor-pointer hover:bg-gray-100 hover:border-blue-400 transition-all group">
                          <Upload className="w-6 h-6 text-gray-400 group-hover:text-blue-500 transition-colors" />
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleFileChange}
                            className="hidden"
                          />
                        </label>
                      )}
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-700 mb-1">Click the box to upload</p>
                        <p className="text-xs text-gray-500">
                          PNG, JPG or WEBP up to 5MB
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Address Details</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Address Line 1 <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="address_line1"
                      value={formData.address_line1}
                      onChange={handleChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Street address"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Address Line 2
                    </label>
                    <input
                      type="text"
                      name="address_line2"
                      value={formData.address_line2}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Apartment, suite, unit, building, floor, etc."
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        City <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        name="city"
                        value={formData.city}
                        onChange={handleChange}
                        required
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="City"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        State/Region <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        name="state"
                        value={formData.state}
                        onChange={handleChange}
                        required
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="State or region"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Postal Code <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        name="postal_code"
                        value={formData.postal_code}
                        onChange={handleChange}
                        required
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Postal code"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Country <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        name="country"
                        value={formData.country}
                        onChange={handleChange}
                        required
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Country"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Contact Information</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Phone Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      name="phone"
                      value={formData.phone}
                      onChange={handleChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="+65 1234 5678"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Email <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="info@company.com"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Website
                    </label>
                    <input
                      type="url"
                      name="website"
                      value={formData.website}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="https://www.company.com"
                    />
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Business Details</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      GST Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="gst_number"
                      value={formData.gst_number}
                      onChange={handleChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="Enter GST number"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Currency <span className="text-red-500">*</span>
                    </label>
                    <select
                      name="currency"
                      value={formData.currency}
                      onChange={handleChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="SGD">SGD - Singapore Dollar</option>
                      <option value="USD">USD - US Dollar</option>
                      <option value="EUR">EUR - Euro</option>
                      <option value="GBP">GBP - British Pound</option>
                      <option value="MYR">MYR - Malaysian Ringgit</option>
                      <option value="INR">INR - Indian Rupee</option>
                    </select>
                  </div>

                  <div className="md:col-span-1">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Timezone <span className="text-red-500">*</span>
                    </label>
                    <select
                      name="timezone"
                      value={formData.timezone}
                      onChange={handleChange}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                      <option value="America/New_York">America/New York (EST)</option>
                      <option value="America/Los_Angeles">America/Los Angeles (PST)</option>
                      <option value="Europe/London">Europe/London (GMT)</option>
                      <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
                      <option value="Australia/Sydney">Australia/Sydney (AEDT)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      GST Percentage (%)
                    </label>
                    <input
                      type="number"
                      name="gst_percentage"
                      value={formData.gst_percentage}
                      onChange={handleChange}
                      min="0"
                      max="100"
                      step="0.01"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="e.g. 9"
                    />
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-gray-200 bg-gray-50 rounded-b-lg">
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        Save Changes
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {activeTab === 'delivery' && (
          <form onSubmit={handleDeliverySave}>
            <div className="bg-white rounded-lg shadow-sm">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900">Delivery Providers</h2>
                <p className="text-sm text-gray-600 mt-1">Configure your delivery provider integrations</p>
              </div>
              <div className="p-6 space-y-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Default Provider</label>
                  <select
                    value={deliveryConfig.defaultProviderId}
                    onChange={e => setDeliveryConfig(p => ({ ...p, defaultProviderId: e.target.value }))}
                    className="w-full md:w-64 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">None</option>
                    {providers.map(p => (
                      <option key={p.id} value={p.id}>{p.displayName}</option>
                    ))}
                  </select>
                </div>

                {providers.map((p, idx) => (
                  <div key={p.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-medium text-gray-900">{p.displayName}</span>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={p.enabled}
                          onChange={e => {
                            const newProviders = [...providers];
                            newProviders[idx].enabled = e.target.checked;
                            setProviders(newProviders);
                          }}
                          className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                        />
                        <span className="text-sm text-gray-600">Enabled</span>
                      </label>
                    </div>
                    {p.enabled && (
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">API Key</label>
                        <input
                          type="password"
                          value={p.apiKey || ''}
                          onChange={e => {
                            const newProviders = [...providers];
                            newProviders[idx].apiKey = e.target.value;
                            setProviders(newProviders);
                          }}
                          placeholder={`Enter ${p.displayName} API key`}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="p-6 border-t border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Delivery Pricing</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Default Fee (SGD)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.50"
                      value={deliveryConfig.defaultDeliveryFee}
                      onChange={e => setDeliveryConfig(p => ({ ...p, defaultDeliveryFee: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Free Delivery Threshold (SGD)</label>
                    <input
                      type="number"
                      min="0"
                      value={deliveryConfig.freeDeliveryThreshold}
                      onChange={e => setDeliveryConfig(p => ({ ...p, freeDeliveryThreshold: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Max Distance (km)</label>
                    <input
                      type="number"
                      min="1"
                      value={deliveryConfig.maxDeliveryDistanceKm}
                      onChange={e => setDeliveryConfig(p => ({ ...p, maxDeliveryDistanceKm: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-gray-200 bg-gray-50 rounded-b-lg">
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium flex items-center gap-2"
                  >
                    <Save className="h-4 w-4" />
                    Save Delivery Settings
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {activeTab === 'notifications' && (
          <form onSubmit={handleNotifSave}>
            <div className="bg-white rounded-lg shadow-sm">
              <div className="p-6 border-b border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900">Email Notifications</h2>
                <p className="text-sm text-gray-600 mt-1">Control which emails are sent to customers</p>
              </div>
              <div className="p-6 space-y-4">
                {[
                  { key: 'emailOrderConfirmation' as const, label: 'Order Confirmation', desc: 'Send email when order is placed' },
                  { key: 'emailRefundNotification' as const, label: 'Refund Notification', desc: 'Send email when refund is processed' },
                  { key: 'emailDeliveryUpdate' as const, label: 'Delivery Updates', desc: 'Send email on delivery status changes' },
                ].map(({ key, label, desc }) => (
                  <label key={key} className="flex items-center justify-between cursor-pointer p-3 rounded-lg hover:bg-gray-50 transition-colors">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{label}</div>
                      <div className="text-xs text-gray-500">{desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifConfig[key]}
                      onChange={e => setNotifConfig(p => ({ ...p, [key]: e.target.checked }))}
                      className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                    />
                  </label>
                ))}
              </div>

              <div className="p-6 border-t border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">SMS Notifications</h2>
                <div className="space-y-4">
                  {[
                    { key: 'smsOrderConfirmation' as const, label: 'Order Confirmation SMS', desc: 'Send SMS when order is confirmed' },
                    { key: 'smsDeliveryUpdate' as const, label: 'Delivery Update SMS', desc: 'Send SMS on out-for-delivery and delivered' },
                  ].map(({ key, label, desc }) => (
                    <label key={key} className="flex items-center justify-between cursor-pointer p-3 rounded-lg hover:bg-gray-50 transition-colors">
                      <div>
                        <div className="text-sm font-medium text-gray-900">{label}</div>
                        <div className="text-xs text-gray-500">{desc}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={notifConfig[key]}
                        onChange={e => setNotifConfig(p => ({ ...p, [key]: e.target.checked }))}
                        className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="p-6 border-t border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Admin Alerts</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Admin Alert Email</label>
                    <input
                      type="email"
                      value={notifConfig.adminAlertEmail}
                      onChange={e => setNotifConfig(p => ({ ...p, adminAlertEmail: e.target.value }))}
                      placeholder="admin@company.com"
                      className="w-full md:w-80 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <label className="flex items-center justify-between cursor-pointer p-3 rounded-lg hover:bg-gray-50 transition-colors">
                    <div>
                      <div className="text-sm font-medium text-gray-900">Low Stock Alerts</div>
                      <div className="text-xs text-gray-500">Alert admin when product stock falls below threshold</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={notifConfig.lowStockAlertEnabled}
                      onChange={e => setNotifConfig(p => ({ ...p, lowStockAlertEnabled: e.target.checked }))}
                      className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                    />
                  </label>
                  {notifConfig.lowStockAlertEnabled && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Low Stock Threshold (units)</label>
                      <input
                        type="number"
                        min="1"
                        value={notifConfig.lowStockThreshold}
                        onChange={e => setNotifConfig(p => ({ ...p, lowStockThreshold: e.target.value }))}
                        className="w-32 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="p-6 border-t border-gray-200 bg-gray-50 rounded-b-lg">
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium flex items-center gap-2"
                  >
                    <Save className="h-4 w-4" />
                    Save Notification Settings
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </div>
    </Layout>
  );
}
