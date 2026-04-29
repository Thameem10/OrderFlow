import { useState, useEffect, useRef } from 'react';
import { Modal } from './Modal';
import { Plus, Trash2, Search, Loader2 } from 'lucide-react';
import { api } from '../services/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { Product } from '../types';

interface StockAdjustmentFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => Promise<void>;
  stockAdjustment?: any;
  locations: any[];
  saving: boolean;
  nextSaCode?: string;
}

const emptyItem = () => ({
  sku: '',
  productName: '',
  quantity: '',
  qoh: 0
});

export function StockAdjustmentFormModal({
  isOpen,
  onClose,
  onSubmit,
  stockAdjustment,
  locations,
  saving,
  nextSaCode
}: StockAdjustmentFormModalProps) {
  const { autoGenSACode, advancedStockManagement } = useSettings();
  const { error: toastError } = useToast();
  const [tranNo, setTranNo] = useState('');
  const [tranDate, setTranDate] = useState(new Date().toISOString().split('T')[0]);
  const [type, setType] = useState<'ADD' | 'DEDUCT'>('ADD');
  const [locationId, setLocationId] = useState<string>('');
  const [items, setItems] = useState<any[]>([emptyItem()]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [productList, setProductList] = useState<Product[]>([]);
  const [selectedProductsCache, setSelectedProductsCache] = useState<Record<string, Product>>({});
  const [itemSearch, setItemSearch] = useState<{ idx: number; text: string; field: 'sku' | 'productName' } | null>(null);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setErrors({});
      return;
    }

    setErrors({});
    if (stockAdjustment) {
      setTranNo(stockAdjustment.tranNo);
      const dateValue = new Date(stockAdjustment.tranDate);
      setTranDate(!isNaN(dateValue.getTime()) ? dateValue.toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
      setType(stockAdjustment.type);
      setLocationId(stockAdjustment.locationId?.toString() || '');
      setItems(stockAdjustment.items?.length ? [...stockAdjustment.items] : [emptyItem()]);

      const cache: Record<string, any> = {};
      stockAdjustment.items?.forEach((item: any) => {
        cache[item.sku] = { sku: item.sku, name: item.productName };
      });
      setSelectedProductsCache(prev => ({ ...prev, ...cache }));
    } else {
      setTranNo(nextSaCode || '');
      setTranDate(new Date().toISOString().split('T')[0]);
      setType('ADD');
      setLocationId('');
      setItems([emptyItem()]);
    }
  }, [stockAdjustment, isOpen, nextSaCode]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setItemSearch(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!itemSearch?.text || itemSearch.text.length < 2) {
      setProductList([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearchingProducts(true);
      try {
        const res = await api.products.list({ search: itemSearch.text, limit: 10 });
        setProductList(res.data);
      } catch (err) {
        console.error('Failed to fetch products', err);
      } finally {
        setSearchingProducts(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [itemSearch?.text]);

  useEffect(() => {
    if (!locationId || !advancedStockManagement) return;
    const loc = locations.find(l => l.id === Number(locationId));
    if (!loc) return;

    setItems(prev => prev.map(item => {
      const product = productList.find(p => p.sku === item.sku) || selectedProductsCache[item.sku];
      if (product) {
        const stock = (product as Product).stock as Record<string, number>;
        const qoh = stock ? (stock[loc.name] ?? 0) : item.qoh;
        return { ...item, qoh };
      }
      return item;
    }));
  }, [locationId, productList, locations, selectedProductsCache, advancedStockManagement]);

  const updateItem = (idx: number, field: string, value: any) => {
    setItems(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });

    if (field === 'sku') {
      setItemSearch({ idx, text: String(value), field: 'sku' });
    } else if (field === 'productName') {
      setItemSearch({ idx, text: String(value), field: 'productName' });
    }
  };

  const selectProduct = (idx: number, product: Product) => {
    setSelectedProductsCache(prev => ({ ...prev, [product.sku]: product }));
    setItems(prev => {
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        sku: product.sku,
        productName: product.name,
        qoh: product.quantity || 0
      };
      return next;
    });
    setItemSearch(null);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'Enter' && itemSearch?.text) {
      const match = productList.find(p =>
        itemSearch.field === 'sku'
          ? p.sku.toLowerCase() === itemSearch.text.toLowerCase()
          : p.name.toLowerCase() === itemSearch.text.toLowerCase()
      );
      if (match) {
        e.preventDefault();
        selectProduct(idx, match);
      }
    }
  };

  const addItem = () => setItems(prev => [...prev, emptyItem()]);
  const removeItem = (idx: number) => {
    if (items.length > 1) setItems(prev => prev.filter((_, i) => i !== idx));
    else setItems([emptyItem()]);
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (advancedStockManagement && !locationId) newErrors.locationId = 'Location required';

    const validItems = items.filter(i => i.sku.trim() || i.productName.trim());
    if (validItems.length === 0) {
      newErrors.items = 'At least one item required';
    } else {
      validItems.forEach((item, idx) => {
        if (!item.sku) newErrors[`item_${idx}_sku`] = 'Required';

        const qty = Number(item.quantity);
        if (!item.quantity || isNaN(qty) || qty <= 0) {
          newErrors[`item_${idx}_qty`] = 'Required';
        } else if (type === 'DEDUCT' && qty > (item.qoh || 0)) {
          newErrors[`item_${idx}_qty`] = 'Insufficient';
          toastError(`Insufficient stock for SKU: ${item.sku}. Max available: ${item.qoh}`);
        }
      });
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleFormSubmit = (targetStatus: 'HOLD' | 'OPEN') => {
    if (!validate()) return;

    const payload = {
      tranNo: autoGenSACode && !stockAdjustment ? undefined : tranNo,
      tranDate,
      type,
      locationId: advancedStockManagement && locationId ? Number(locationId) : null,
      status: targetStatus,
      items: items.filter(i => i.sku || i.productName).map(i => ({
        ...i,
        quantity: Number(i.quantity),
        qoh: Number(i.qoh)
      }))
    };

    onSubmit(payload);
  };

  const inputCls = "w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500 transition-all";

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={stockAdjustment ? `Edit – ${stockAdjustment.tranNo}` : 'New Stock Adjustment'}
      maxWidth="max-w-4xl"
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Tran No</label>
            <input
              type="text"
              required={!stockAdjustment && autoGenSACode ? false : true}
              disabled={!stockAdjustment && autoGenSACode}
              value={tranNo}
              onChange={e => setTranNo(e.target.value)}
              className={!stockAdjustment && autoGenSACode ? 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-400 italic' : inputCls}
              placeholder={!stockAdjustment && autoGenSACode ? 'Auto-generated' : 'e.g., SA2025...'}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Tran Date</label>
            <input
              type="date"
              required
              value={tranDate}
              onChange={e => setTranDate(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Adjustment Type</label>
            <select
              value={type}
              onChange={e => setType(e.target.value as any)}
              className={inputCls}
            >
              <option value="ADD">ADD (+)</option>
              <option value="DEDUCT">DEDUCT (-)</option>
            </select>
          </div>

          {advancedStockManagement && (
            <div className="md:col-span-1">
              <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Location</label>
              <select
                value={locationId}
                onChange={e => { setLocationId(e.target.value); setErrors(p => ({ ...p, locationId: '' })); }}
                required={advancedStockManagement}
                className={`${inputCls} ${errors.locationId ? 'border-red-500 ring-2 ring-red-500' : 'border-gray-200 focus:ring-blue-500 focus:ring-2'}`}
              >
                <option value="">Select Location</option>
                {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
              {errors.locationId && <p className="text-[10px] text-red-500 mt-1 uppercase font-bold">{errors.locationId}</p>}
            </div>
          )}
        </div>

        <section>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Adjustment Items</h3>
              {errors.items && <span className="text-xs font-medium text-red-500 px-2 py-0.5 bg-red-50 rounded-full">{errors.items}</span>}
            </div>
            <button type="button" onClick={addItem} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-blue-600 hover:bg-blue-50 rounded-lg">
              <Plus className="h-4 w-4" /> Add line
            </button>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-lg min-h-[100px] max-h-[200px] overflow-y-auto pb-10">
            <table className="min-w-full text-sm table-fixed">
              <thead className="bg-gray-50 sticky top-0 z-10 shadow-sm border-b border-gray-100">
                <tr>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-[20%] bg-gray-50">SKU</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-[40%] bg-gray-50">Product Name</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-[15%] bg-gray-50">QOH</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-[15%] bg-gray-50 border-r border-gray-100">Adjust Qty</th>
                  <th className="px-3 py-2 text-right w-10 bg-gray-50"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item, idx) => (
                  <tr key={idx} className="hover:bg-gray-50/50 group">
                    <td className="px-3 py-3 relative align-top">
                      <div className="relative">
                        <input
                          type="text"
                          value={item.sku}
                          onChange={e => updateItem(idx, 'sku', e.target.value)}
                          onKeyDown={e => handleSearchKeyDown(e, idx)}
                          className={`w-42 pl-7 pr-2 py-2 border rounded text-xs focus:ring-1 outline-none ${errors[`item_${idx}_sku`] ? 'border-red-500 ring-1 ring-red-500' : 'border-gray-200 focus:ring-blue-500'}`}
                          placeholder="Search SKU"
                        />
                        <Search className="h-3 w-3 text-gray-400 absolute left-2 top-1/2 -translate-y-1/2" />
                      </div>
                      {itemSearch?.idx === idx && itemSearch.field === 'sku' && itemSearch.text.length >= 2 && (
                        <div ref={dropdownRef} className="absolute z-[60] left-3 mt-1 w-[calc(100%-1.5rem)] bg-white border border-gray-200 rounded-lg shadow-xl max-h-48 overflow-y-auto">
                          {searchingProducts ? (
                            <div className="px-3 py-4 text-center">
                              <Loader2 className="w-5 h-5 text-blue-500 animate-spin mx-auto mb-2" />
                              <p className="text-xs text-gray-500">Searching...</p>
                            </div>
                          ) : (
                            <div className="p-1">
                              {productList.map(p => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => selectProduct(idx, p)}
                                  className="w-42 px-3 py-1.5 text-left text-xs hover:bg-blue-50 flex flex-col border-b border-gray-50 last:border-0 rounded"
                                >
                                  <div className="flex justify-between items-center w-full">
                                    <span className="font-bold text-blue-600 truncate">{p.sku}</span>
                                    <span className="text-[11px] text-gray-400 truncate ml-2">{p.name}</span>
                                  </div>
                                </button>
                              ))}
                              {productList.length === 0 && (
                                <div className="px-3 py-2 text-xs text-gray-400 italic text-center">No products found</div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 relative align-top">
                      <input
                        type="text"
                        value={item.productName}
                        onChange={e => updateItem(idx, 'productName', e.target.value)}
                        onKeyDown={e => handleSearchKeyDown(e, idx)}
                        className="w-42 px-2 py-2 border border-gray-200 rounded text-xs focus:ring-1 outline-none focus:ring-blue-500"
                        placeholder="Search Name"
                      />
                      {itemSearch?.idx === idx && itemSearch.field === 'productName' && itemSearch.text.length >= 2 && (
                        <div ref={dropdownRef} className="absolute z-[60] left-3 mt-1 w-[calc(100%-1.5rem)] bg-white border border-gray-200 rounded-lg shadow-xl max-h-48 overflow-y-auto">
                          {searchingProducts ? (
                            <div className="px-3 py-4 text-center">
                              <Loader2 className="w-5 h-5 text-blue-500 animate-spin mx-auto mb-2" />
                              <p className="text-[10px] text-gray-500">Searching...</p>
                            </div>
                          ) : (
                            <div className="p-1">
                              {productList.map(p => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => selectProduct(idx, p)}
                                  className="w-42 px-3 py-1.5 text-left text-xs hover:bg-blue-50 flex flex-col border-b border-gray-50 last:border-0 rounded"
                                >
                                  <div className="flex justify-between items-center w-full">
                                    <span className="text-xs font-bold text-blue-600">{p.sku}</span>
                                    <span className="text-xs text-gray-700 truncate ml-2 font-medium">{p.name}</span>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="w-32 px-2 py-2 border border-gray-200 rounded text-xs bg-gray-50 text-gray-500 text-center mt-0.5">
                        {item.qoh}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top border-r border-gray-50">
                      <input
                        type="number"
                        min="1"
                        required
                        value={item.quantity}
                        onChange={e => updateItem(idx, 'quantity', e.target.value)}
                        className={`w-40 px-2 py-1.5 text-center bg-blue-50/30 border rounded focus:ring-1 outline-none font-medium ${errors[`item_${idx}_qty`] ? 'border-red-500 ring-1 ring-red-500' : 'border-blue-100 focus:ring-blue-500'}`}
                      />
                    </td>
                    <td className="px-2 py-3 text-right align-top pt-[14px]">
                      <button type="button" onClick={() => removeItem(idx)} className="text-gray-300 hover:text-red-500 p-1 rounded-md hover:bg-red-50 transition-colors">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="flex gap-4 pt-4 border-t border-gray-100">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50">
            Cancel
          </button>

          <button
            type="button"
            onClick={() => handleFormSubmit('HOLD')}
            disabled={saving}
            className="flex-1 px-4 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 shadow-sm transition-all flex items-center justify-center gap-2 uppercase tracking-wide"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Hold
          </button>

          <button
            type="button"
            onClick={() => handleFormSubmit('OPEN')}
            disabled={saving}
            className="flex-1 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm transition-all flex items-center justify-center gap-2 uppercase tracking-wide"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save
          </button>
        </div>
      </div>
    </Modal>
  );
}
