import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { Location, LocationName } from '../types';

interface LocationFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (location: Partial<Location>) => void;
  location?: Location;
  nextLocationCode?: string;
}

export function LocationFormModal({ isOpen, onClose, onSave, location, nextLocationCode }: LocationFormModalProps) {
  const { autoGenLocationCode } = useSettings();
  const [formData, setFormData] = useState({
    name: '' as LocationName | '',
    type: '',
    code: '',
    pincodes: '',
    cutoffTime: '',
    deliveryWindow: '',
    charge0to10: '',
    charge11to25: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const setField = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => {
        const n = { ...prev };
        delete n[field];
        return n;
      });
    }
  };

  useEffect(() => {
    if (location) {
      const charge0to10 = location.deliveryCharges.find(c => c.minWeight === 0)?.charge || 0;
      const charge11to25 = location.deliveryCharges.find(c => c.minWeight === 11)?.charge || 0;

      setFormData({
        name: location.name,
        type: location.type || '',
        code: location.code || '',
        pincodes: location.pincodes.join(', '),
        cutoffTime: location.cutoffTime,
        deliveryWindow: location.deliveryWindow,
        charge0to10: charge0to10.toString(),
        charge11to25: charge11to25.toString(),
      });
    } else {
      setFormData({
        name: '',
        type: '',
        code: nextLocationCode || '',
        pincodes: '',
        cutoffTime: '',
        deliveryWindow: '',
        charge0to10: '',
        charge11to25: '',
      });
    }
    setErrors({});
  }, [location, isOpen, nextLocationCode]);

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.name?.trim()) newErrors.name = 'Location Name is required';
    if (!formData.type?.trim()) newErrors.type = 'Location Type is required';
    if (!formData.code?.trim() && !(!location && autoGenLocationCode)) {
      newErrors.code = 'Location Code is required';
    }
    if (!formData.pincodes?.trim()) newErrors.pincodes = 'Pincodes are required';
    if (!formData.cutoffTime?.trim()) newErrors.cutoffTime = 'Cut-off Time is required';
    if (!formData.deliveryWindow?.trim()) newErrors.deliveryWindow = 'Delivery Window is required';

    if (!formData.charge0to10?.trim()) {
      newErrors.charge0to10 = 'Base charge is required';
    } else if (isNaN(parseFloat(formData.charge0to10))) {
      newErrors.charge0to10 = 'Must be a number';
    }

    if (!formData.charge11to25?.trim()) {
      newErrors.charge11to25 = 'Base charge is required';
    } else if (isNaN(parseFloat(formData.charge11to25))) {
      newErrors.charge11to25 = 'Must be a number';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const pincodeArray = formData.pincodes
      .split(',')
      .map(p => p.trim())
      .filter(p => p.length > 0);

    const locationData: Partial<Location> = {
      name: formData.name as LocationName,
      type: formData.type,
      code: formData.code,
      pincodes: pincodeArray,
      cutoffTime: formData.cutoffTime,
      deliveryWindow: formData.deliveryWindow,
      deliveryCharges: [
        { minWeight: 0, maxWeight: 10, charge: parseFloat(formData.charge0to10) },
        { minWeight: 11, maxWeight: 25, charge: parseFloat(formData.charge11to25) },
      ],
    };

    if (location) {
      locationData.id = location.id;
    }

    onSave(locationData);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200 sticky top-0 bg-white">
          <h2 className="text-xl font-semibold text-gray-900">
            {location ? 'Edit Location' : 'Add New Location'}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Location Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.name}
                maxLength={100}
                onChange={(e) => setField('name', e.target.value as LocationName)}
                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.name ? 'border-red-500' : 'border-gray-300'}`}
                placeholder="e.g., Tampines"
              />
              {errors.name && <p className="mt-1 text-sm text-red-500">{errors.name}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Location Type <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.type}
                  maxLength={50}
                  onChange={(e) => setField('type', e.target.value)}
                  className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.type ? 'border-red-500' : 'border-gray-300'}`}
                  placeholder="e.g., TP"
                />
                {errors.type && <p className="mt-1 text-sm text-red-500">{errors.type}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Location Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  disabled={!!(!location && autoGenLocationCode)}
                  value={formData.code}
                  maxLength={50}
                  onChange={(e) => setField('code', e.target.value)}
                  className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:text-gray-500 ${errors.code ? 'border-red-500' : 'border-gray-300'}`}
                  placeholder={autoGenLocationCode ? "Auto-generated" : "e.g., LOC001"}
                  readOnly={autoGenLocationCode}
                />
                {errors.code && <p className="mt-1 text-sm text-red-500">{errors.code}</p>}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Pincodes <span className="text-red-500">*</span>
            </label>
            <textarea
              value={formData.pincodes}
              maxLength={500}
              onChange={(e) => setField('pincodes', e.target.value)}
              className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.pincodes ? 'border-red-500' : 'border-gray-300'}`}
              placeholder="Enter pincodes separated by commas (e.g., 520101, 520102, 520103)"
              rows={3}
            />
            {errors.pincodes ? <p className="mt-1 text-sm text-red-500">{errors.pincodes}</p> : <p className="mt-1 text-sm text-gray-500">Separate multiple pincodes with commas</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Cut-off Time <span className="text-red-500">*</span>
              </label>
              <input
                type="time"
                value={formData.cutoffTime}
                maxLength={20}
                onChange={(e) => setField('cutoffTime', e.target.value)}
                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.cutoffTime ? 'border-red-500' : 'border-gray-300'}`}
              />
              {errors.cutoffTime && <p className="mt-1 text-sm text-red-500">{errors.cutoffTime}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Delivery Window <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={formData.deliveryWindow}
                maxLength={100}
                onChange={(e) => setField('deliveryWindow', e.target.value)}
                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.deliveryWindow ? 'border-red-500' : 'border-gray-300'}`}
                placeholder="e.g., 16:00 - 20:00"
              />
              {errors.deliveryWindow && <p className="mt-1 text-sm text-red-500">{errors.deliveryWindow}</p>}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Delivery Charges
            </label>
            <div className="space-y-3">
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <label className="block text-sm text-gray-600 mb-1">
                    0 - 10 kg <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                    <input
                      type="number"
                      step="0.01"
                      maxLength={10}
                      value={formData.charge0to10}
                      onChange={(e) => {
                        if (e.target.value.length <= 10) setField('charge0to10', e.target.value);
                      }}
                      className={`w-full pl-8 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.charge0to10 ? 'border-red-500' : 'border-gray-300'}`}
                      placeholder="0.00"
                    />
                  </div>
                  {errors.charge0to10 && <p className="mt-1 text-sm text-red-500">{errors.charge0to10}</p>}
                </div>
                <div className="flex-1">
                  <label className="block text-sm text-gray-600 mb-1">
                    11 - 25 kg <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                    <input
                      type="number"
                      step="0.01"
                      maxLength={10}
                      value={formData.charge11to25}
                      onChange={(e) => {
                        if (e.target.value.length <= 10) setField('charge11to25', e.target.value);
                      }}
                      className={`w-full pl-8 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent ${errors.charge11to25 ? 'border-red-500' : 'border-gray-300'}`}
                      placeholder="0.00"
                    />
                  </div>
                  {errors.charge11to25 && <p className="mt-1 text-sm text-red-500">{errors.charge11to25}</p>}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
            >
              {location ? 'Update Location' : 'Add Location'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
