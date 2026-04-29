import { useState, useEffect } from 'react';
import { User, Mail, Phone, MapPin, Briefcase, Calendar, Camera, Edit2, Check, X } from 'lucide-react';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';

interface ProfileField {
  label: string;
  value: string;
  icon: React.ReactNode;
  editable?: boolean;
}

export function MyProfile() {
  const { user, refreshUser } = useAuth();
  const { success, error } = useToast();
  const [loading, setLoading] = useState(true);
  const [editingField, setEditingField] = useState<string | null>(null);
  const [profileData, setProfileData] = useState({
    name: '',
    email: '',
    phone: '',
    locationId: null as number | null,
    bio: '',
    joinDate: '',
  });
  const [locations, setLocations] = useState<{ id: number; name: string }[]>([]);
  const [editValue, setEditValue] = useState<string | number>('');

  const loadProfile = async () => {
    try {
      const [data, locsData] = await Promise.all([
        api.auth.me(),
        api.locations.list()
      ]);
      const userData = data as any;
      setLocations(locsData as any[]);
      setProfileData({
        name: userData.name ?? '',
        email: userData.email ?? '',
        phone: userData.phone ?? '',
        locationId: userData.locationId ?? null,
        bio: userData.bio ?? '',
        joinDate: userData.createdAt ? new Date(userData.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '',
      });
    } catch (err) {
      error('Failed to load profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const startEdit = (field: string, currentValue: string | number) => {
    setEditingField(field);
    setEditValue(currentValue);
  };

  const saveEdit = async (field: string) => {
    try {
      const payload = { [field]: editValue };
      await api.auth.updateProfile(payload);

      if (field === 'locationId') {
        setProfileData(prev => ({
          ...prev,
          locationId: Number(editValue)
        }));
      } else {
        setProfileData(prev => ({ ...prev, [field]: editValue }));
      }

      setEditingField(null);
      success(`${field.charAt(0).toUpperCase() + field.slice(1)} updated successfully`);
      refreshUser();
    } catch (err: any) {
      error(err.message || `Failed to update ${field}`);
    }
  };

  const cancelEdit = () => {
    setEditingField(null);
    setEditValue('');
  };

  const currentLocationName = locations.find(l => l.id === profileData.locationId)?.name || 'No location';

  const fields: ProfileField[] = [
    { label: 'Full Name', value: profileData.name, icon: <User className="h-4 w-4" />, editable: true },
    { label: 'Email Address', value: profileData.email, icon: <Mail className="h-4 w-4" />, editable: false },
    { label: 'Phone Number', value: profileData.phone, icon: <Phone className="h-4 w-4" />, editable: true },
    { label: 'Location', value: currentLocationName, icon: <MapPin className="h-4 w-4" />, editable: user?.role === 'Super Admin' },
    { label: 'Role', value: user?.role ?? 'Super Admin', icon: <Briefcase className="h-4 w-4" />, editable: false },
    { label: 'Member Since', value: profileData.joinDate, icon: <Calendar className="h-4 w-4" />, editable: false },
  ];

  if (loading) {
    return (
      <Layout title="My Profile">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-[#4F6AF0] border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="My Profile">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="h-32 bg-gradient-to-r from-[#1A2035] to-[#2d3a5c]" />
          <div className="px-6 pb-6">
            <div className="flex items-end gap-4 -mt-12 mb-4">
              <div className="relative">
                <div className="h-24 w-24 rounded-2xl bg-[#4F6AF0] border-4 border-white shadow-lg flex items-center justify-center text-white text-3xl font-bold uppercase">
                  {user?.name?.substring(0, 2) ?? '??'}
                </div>
                <button className="absolute bottom-0 right-0 h-7 w-7 bg-white border border-gray-200 rounded-lg shadow flex items-center justify-center hover:bg-gray-50 transition-colors">
                  <Camera className="h-3.5 w-3.5 text-gray-600" />
                </button>
              </div>
              <div className="pb-1">
                <h2 className="text-xl font-bold text-gray-900">{profileData.name}</h2>
                <p className="text-sm text-gray-500">{user?.role ?? 'Super Admin'}</p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-gray-700">Bio</label>
                {editingField === 'bio' ? (
                  <div className="flex gap-2">
                    <button onClick={() => saveEdit('bio')} className="flex items-center gap-1 text-xs text-green-600 hover:text-green-700 font-medium">
                      <Check className="h-3.5 w-3.5" /> Save
                    </button>
                    <button onClick={cancelEdit} className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700 font-medium">
                      <X className="h-3.5 w-3.5" /> Cancel
                    </button>
                  </div>
                ) : (
                  <button onClick={() => startEdit('bio', profileData.bio)} className="flex items-center gap-1 text-xs text-[#4F6AF0] hover:text-[#4055CC] font-medium">
                    <Edit2 className="h-3 w-3" /> Edit
                  </button>
                )}
              </div>
              {editingField === 'bio' ? (
                <textarea
                  value={editValue}
                  onChange={e => setEditValue(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 text-sm border border-[#4F6AF0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]/20 resize-none"
                />
              ) : (
                <p className="text-sm text-gray-600 leading-relaxed">{profileData.bio || 'No bio provided.'}</p>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-base font-semibold text-gray-900 mb-5">Personal Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {fields.map(field => {
              const fieldKey = field.label === 'Full Name' ? 'name' : field.label === 'Email Address' ? 'email' : field.label === 'Phone Number' ? 'phone' : field.label === 'Location' ? 'locationId' : 'joinDate';
              const isEditing = editingField === fieldKey;

              return (
                <div key={field.label} className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">{field.label}</label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      {isEditing ? (
                        fieldKey === 'locationId' ? (
                          <select
                            value={editValue}
                            onChange={e => setEditValue(Number(e.target.value))}
                            className="w-full px-3 py-2 text-sm border border-[#4F6AF0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]/20 bg-white"
                            autoFocus
                          >
                            <option value="">Select Location</option>
                            {locations.map(loc => (
                              <option key={loc.id} value={loc.id}>{loc.name}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            value={editValue}
                            onChange={e => setEditValue(e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-[#4F6AF0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F6AF0]/20"
                            autoFocus
                          />
                        )
                      ) : (
                        <div className="flex items-center gap-2.5 px-3 py-2 bg-gray-50 rounded-lg min-h-[40px]">
                          <span className="text-gray-400">{field.icon}</span>
                          <span className="text-sm text-gray-800">{field.value || '-'}</span>
                        </div>
                      )}
                    </div>
                    {field.editable && (
                      <div className="flex gap-1">
                        {isEditing ? (
                          <>
                            <button onClick={() => saveEdit(fieldKey)} className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors">
                              <Check className="h-4 w-4" />
                            </button>
                            <button onClick={cancelEdit} className="p-2 text-gray-400 hover:bg-gray-100 rounded-lg transition-colors">
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => startEdit(fieldKey, fieldKey === 'locationId' ? (profileData.locationId ?? '') : field.value)}
                            className="p-2 text-gray-400 hover:text-[#4F6AF0] hover:bg-blue-50 rounded-lg transition-colors"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-base font-semibold text-gray-900 mb-4">Role & Access</h3>
          <div className="flex items-center gap-4 p-4 bg-blue-50 rounded-xl border border-blue-100">
            <div className="h-12 w-12 rounded-xl bg-[#4F6AF0] flex items-center justify-center shadow">
              <Briefcase className="h-6 w-6 text-white" />
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">{user?.role ?? 'Super Admin'}</p>
              <p className="text-xs text-gray-500 mt-0.5">Access permissions managed by role system</p>
            </div>
            <span className="ml-auto px-3 py-1 bg-green-100 text-green-700 text-xs font-medium rounded-full">Active</span>
          </div>
        </div>
      </div>
    </Layout>
  );
}
