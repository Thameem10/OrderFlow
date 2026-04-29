import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { LocationFormModal } from '../components/LocationFormModal';
import { api } from '../services/api';
import { formatCurrency } from '../utils/format';
import { Plus, Edit2, MapPin, Clock, Truck } from 'lucide-react';
import { Location } from '../types';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';

function mapLocFromApi(o: Record<string, unknown>): Location {
  return {
    id: String(o.id),
    name: o.name as Location['name'],
    type: String(o.type ?? ''),
    code: String(o.code ?? ''),
    pincodes: (o.pincodes as string[]) ?? [],
    cutoffTime: String(o.cutoffTime ?? ''),
    deliveryWindow: String(o.deliveryWindow ?? ''),
    deliveryCharges: (o.deliveryCharges as Location['deliveryCharges']) ?? [],
  };
}

export function Locations() {
  const { success, error: toastError } = useToast();
  const { autoGenLocationCode } = useSettings();
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Location | undefined>();

  const load = () => {
    api.locations.list()
      .then((data) => setLocations((data as Record<string, unknown>[]).map(mapLocFromApi)))
      .catch(() => toastError('Failed to load locations.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleAddLocation = () => {
    setEditingLocation(undefined);
    setIsModalOpen(true);
  };

  const handleEditLocation = (location: Location) => {
    setEditingLocation(location);
    setIsModalOpen(true);
  };

  const handleSaveLocation = async (locationData: Partial<Location>) => {
    try {
      if (editingLocation) {
        await api.locations.update(Number(editingLocation.id), locationData);
        success('Location updated successfully.');
      } else {
        await api.locations.create(locationData);
        success('Location created successfully.');
      }
      load();
      setIsModalOpen(false);
    } catch (e) {
      toastError((e as Error).message ?? 'Failed to save location.');
    }
  };

  if (loading) {
    return (
      <Layout title="Location Setup">
        <div className="flex items-center justify-center py-24">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-blue-500 border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Location Setup">
      <div className="mb-6">
        <button
          onClick={handleAddLocation}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Add New Location
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6">
        {locations.map(location => (
          <div key={location.id} className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                  <MapPin className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{location.name}</h2>
                  <p className="text-sm font-medium text-blue-600 uppercase">{location.code}</p>
                </div>
              </div>
              <button
                onClick={() => handleEditLocation(location)}
                className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
              >
                <Edit2 className="w-4 h-4" />
                Edit
              </button>
            </div>

            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-3">
                    <MapPin className="w-4 h-4 text-gray-400" />
                    Pincodes
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {location.pincodes.map(pin => (
                      <span key={pin} className="text-xs px-3 py-1.5 bg-gray-100 text-gray-700 rounded-md font-medium">
                        {pin}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-3">
                    <Clock className="w-4 h-4 text-gray-400" />
                    Cut-off Time
                  </div>
                  <div className="text-base font-semibold text-gray-900">{location.cutoffTime}</div>
                  <p className="text-sm text-gray-500 mt-1">Order deadline</p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-3">
                    <Truck className="w-4 h-4 text-gray-400" />
                    Delivery Window
                  </div>
                  <div className="text-base font-semibold text-gray-900">{location.deliveryWindow}</div>
                  <p className="text-sm text-gray-500 mt-1">Delivery time</p>
                </div>
              </div>

              <div>
                <div className="text-sm font-medium text-gray-700 mb-3">Delivery Charges</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {location.deliveryCharges.length > 0 ? (
                    location?.deliveryCharges?.map((charge, idx) => (
                      <div key={idx} className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-sm text-gray-600 mb-1">Weight Range</div>
                            <div className="text-base font-semibold text-gray-900">
                              {charge?.minWeight || 0} - {charge?.maxWeight || 0} kg
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm text-gray-600 mb-1">Charge</div>
                            <div className="text-lg font-bold text-blue-600">
                              {formatCurrency(charge?.charge || 0)}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm text-gray-600 mb-1">Delivery Charge</div>
                          <div className="text-base font-semibold text-gray-900">All Weights</div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm text-gray-600 mb-1">Charge</div>
                          <div className="text-lg font-bold text-blue-600">{formatCurrency(0)}</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <LocationFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveLocation}
        location={editingLocation}
        nextLocationCode={(() => {
          if (!autoGenLocationCode) return undefined;
          // Calculate max from existing LOCxxx codes
          let max = 0;
          for (const loc of locations) {
            if (loc.code?.startsWith('LOC')) {
              const num = parseInt(loc.code.substring(3), 10);
              if (!isNaN(num) && num > max) max = num;
            }
          }
          // The user specifically asked: "if there is three location , then location code will be LOC004"
          // This implies max(current) + 1, or simply count + 1 if they are sequential.
          // Using max + 1 is safer to avoid duplicates if some were deleted.
          return `LOC${String(Math.max(max, locations.length) + 1).padStart(3, '0')}`;
        })()}
      />
    </Layout>
  );
}
