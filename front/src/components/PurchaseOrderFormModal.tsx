import { useState, useEffect, useRef } from 'react';
import { Modal } from './Modal';
import { formatCurrency } from '../utils/format';
import { Plus, Trash2, Loader2, Search } from 'lucide-react';
import type { ApiVendor, ApiLocation, ApiPO, ApiPOItem } from '../pages/PurchaseOrders';
import { Product } from '../types';
import { api } from '../services/api';
import { useSettings } from '../context/SettingsContext';

const TAX_CLASSES = ['Standard', 'Zero', 'Exempt'];
const CURRENCIES = ['SGD', 'RM', 'USD'];

const formatNameWithWeight = (name: string, weight?: number) => {
  if (!weight || weight <= 0) return name;
  if (weight < 1) {
    return `${name} - ${Math.round(weight * 1000)} g`;
  }
  return `${name} - ${weight} kg`;
};

interface PurchaseOrderFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
  purchaseOrder?: ApiPO | null;
  vendors: ApiVendor[];
  locations: ApiLocation[];
  saving?: boolean;
  nextPoCode?: string;
}

const emptyItem = (): ApiPOItem => ({
  sku: '', productName: '', description: '',
  uom: '', uomType: '',
  quantity: 0, focQuantity: 0, unitCost: 0,
  discount: 0, sellingPrice: 0, qoh: 0, netPrice: 0, total: 0,
});

export function PurchaseOrderFormModal({
  isOpen, onClose, onSubmit, purchaseOrder, vendors, locations, saving, nextPoCode
}: PurchaseOrderFormModalProps) {
  const { autoGenPOCode, advancedStockManagement } = useSettings();
  const today = new Date().toISOString().slice(0, 10);

  const [tranDate, setTranDate] = useState(today);
  const [deliveryDate, setDeliveryDate] = useState(today);
  const [referenceNo, setReferenceNo] = useState('');
  const [currencyCode, setCurrencyCode] = useState('SGD');
  const [conversionRate, setConversionRate] = useState('1');
  const [taxClass, setTaxClass] = useState('Standard');
  const [vendorId, setVendorId] = useState<number | ''>('');
  const [locationId, setLocationId] = useState<number | ''>('');
  const [deliveryLocationId, setDeliveryLocationId] = useState<number | ''>('');
  const [items, setItems] = useState<ApiPOItem[]>([emptyItem()]);
  const [productList, setProductList] = useState<Product[]>([]);
  const [selectedProductsCache, setSelectedProductsCache] = useState<Record<string, Product>>({});
  const [itemSearch, setItemSearch] = useState<{ idx: number; text: string; field: 'sku' | 'productName' } | null>(null);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [status, setStatus] = useState<'OPEN' | 'HOLD'>('OPEN');
  const [isEditingHold, setIsEditingHold] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [uomOptions, setUomOptions] = useState<string[]>([]);
  const [uomTypeOptions, setUomTypeOptions] = useState<string[]>([]);
  const [gstPercentage, setGstPercentage] = useState(0);

  const selectedVendor = vendors.find(v => v.id === Number(vendorId)) ?? null;

  const [tranNo, setTranNo] = useState('');

  useEffect(() => {
    api.wholesalePrices.getEnums()
      .then(res => {
        setUomOptions(res.uom);
        setUomTypeOptions(res.uomType);
      })
      .catch(err => console.error('Failed to fetch enums', err));

    api.companySettings.get()
      .then((res: any) => setGstPercentage(Number(res.gst_percentage) || 0))
      .catch(err => console.error('Failed to fetch company settings', err));
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    if (purchaseOrder) {
      const po = purchaseOrder;
      setTranNo(po.tranNo);
      setTranDate(po.tranDate.slice(0, 10));
      setDeliveryDate(po.deliveryDate.slice(0, 10));
      setReferenceNo(po.referenceNo ?? '');
      setCurrencyCode(po.currencyCode);
      setConversionRate(String(po.conversionRate));
      setTaxClass(po.taxClass);
      setVendorId(po.vendorId);
      setLocationId(po.locationId);
      setDeliveryLocationId(po.deliveryLocationId);
      if (po.status === 'HOLD') {
        setIsEditingHold(true);
        setStatus('OPEN');
      } else {
        setIsEditingHold(false);
        setStatus(po.status as 'OPEN' | 'HOLD' || 'OPEN');
      }
      const loadedItems = po.items.length ? [...po.items] : [emptyItem()];
      setItems(loadedItems);

      // Fetch weights for loaded items
      const fetchWeights = async () => {
        const uniqueSkus = Array.from(new Set(loadedItems.map(i => i.sku).filter(Boolean)));
        for (const sku of uniqueSkus) {
          try {
            const res = await api.products.list({ search: sku, limit: 1 });
            const p = res.data[0];
            if (p && p.sku === sku) {
              const productObj: Product = {
                id: String(p.id),
                name: String(p.name),
                sku: String(p.sku),
                weight: Number(p.weight),
                basePrice: Number(p.basePrice),
                stock: (p.stock as any) ?? {},
                quantity: Number(p.quantity ?? 0),
                productUoms: p.productUoms,
                categoryId: String(p.categoryId || ''),
                brandId: String(p.brandId || ''),
                hotSelling: Boolean(p.hotSelling),
                status: (p.status || 'ACTIVE') as any,
              };
              setSelectedProductsCache(prev => ({ ...prev, [sku]: productObj }));

              // Re-format name for items with this SKU
              setItems(current => current.map(item =>
                item.sku === sku
                  ? { ...item, productName: formatNameWithWeight(p.name, p.weight) }
                  : item
              ));
            }
          } catch (err) {
            console.error('Failed to fetch product for weight', sku, err);
          }
        }
      };
      fetchWeights();
    } else {
      setTranNo(nextPoCode ?? '');
      setTranDate(today);
      setDeliveryDate(today);
      setReferenceNo('');
      setCurrencyCode('SGD');
      setConversionRate('1');
      setTaxClass('Standard');
      setVendorId('');
      if (advancedStockManagement && locations.length > 0) {
        setLocationId(locations[0].id);
        setDeliveryLocationId(locations[0].id);
      } else {
        setLocationId('');
        setDeliveryLocationId('');
      }
      setStatus('OPEN');
      setIsEditingHold(false);
      setItems([emptyItem()]);
    }
  }, [isOpen, purchaseOrder, locations, today, nextPoCode, advancedStockManagement]);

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
        const res = await api.products.list({ search: itemSearch.text, limit: 1000 });
        const allProducts = res.data as any[];
        setProductList(allProducts
          .filter(p => (p.status || 'ACTIVE') === 'ACTIVE')
          .map(p => ({
            id: String(p.id),
            name: String(p.name),
            sku: String(p.sku),
            categoryId: String(p.categoryId),
            brandId: String(p.brandId),
            weight: Number(p.weight),
            basePrice: Number(p.basePrice),
            promoPrice: p.promoPrice != null ? Number(p.promoPrice) : undefined,
            stock: (p.stock as Record<string, number>) ?? {},
            hotSelling: Boolean(p.hotSelling),
            status: (p.status as any) ?? 'ACTIVE',
            imageUrl: p.imageUrl ? String(p.imageUrl) : undefined,
            quantity: Number(p.quantity ?? 0),
            productUoms: p.productUoms,
          })));
      } catch (err) {
        console.error('Failed to fetch products', err);
      } finally {
        setSearchingProducts(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [itemSearch?.text]);

  useEffect(() => {
    setItems(prev => prev.map(item => {
      const product = productList.find(p => p.sku === item.sku) || selectedProductsCache[item.sku];
      if (product) {
        if (!locationId) {
          return { ...item, qoh: product.quantity || 0 };
        }
        const loc = locations.find(l => l.id === Number(locationId));
        if (loc) {
          return { ...item, qoh: (product.stock as Record<string, number>)[loc.name] || 0 };
        }
      }
      return item;
    }));
  }, [locationId, productList, locations, selectedProductsCache]);

  const calculateItemTotals = (item: ApiPOItem): ApiPOItem => {
    const qty = Number(item.quantity) || 0;
    const cost = Number(item.unitCost) || 0;
    const disc = Number(item.discount) || 0;

    const netPrice = cost * (1 - disc / 100);
    const total = qty * netPrice;

    return { ...item, netPrice, total };
  };

  useEffect(() => {
    if (!isOpen) return;
    setItems(prev => prev.map(item => calculateItemTotals(item)));
  }, [vendorId, gstPercentage, isOpen]);

  const updateItem = (idx: number, field: keyof ApiPOItem, value: any) => {
    setItems(prev => {
      const next = [...prev];
      let item = { ...next[idx], [field]: value };
      if (['quantity', 'focQuantity', 'unitCost', 'discount', 'sellingPrice'].includes(String(field))) {
        const val = Math.max(0, Number(value) || 0);
        (item as any)[field] = val;
        item = calculateItemTotals(item);
      }
      next[idx] = item;
      return next;
    });

    if (field === 'sku') {
      setItemSearch({ idx, text: String(value), field: 'sku' });
    } else if (field === 'productName') {
      setItemSearch({ idx, text: String(value), field: 'productName' });
    }
  };

  const selectProduct = async (idx: number, product: Product) => {
    const loc = locations.find(l => l.id === Number(locationId));
    const locationName = loc ? loc.name : '';
    const qoh = loc
      ? ((product.stock as Record<string, number>)[locationName] || 0)
      : (product.quantity || 0);

    setSelectedProductsCache(prev => ({ ...prev, [product.sku]: product }));

    // Fetch wholesale info for UOM/UOMType
    let wholesaleInfo: any = null;
    try {
      wholesaleInfo = await api.wholesalePrices.getForProduct(Number(product.id));
    } catch (err) {
      console.warn('No wholesale info found for product', product.id);
    }

    setItems(prev => {
      const existingIdx = prev.findIndex((item, i) => i !== idx && item.sku.toLowerCase() === product.sku.toLowerCase());

      if (existingIdx !== -1) {
        // Combine with existing row
        const next = [...prev];
        const current = next[idx];
        let existing = { ...next[existingIdx] };

        // Combine quantity: if current row has qty > 0, add it. Otherwise add 1 for a fresh selection.
        const addQty = current.quantity > 0 ? current.quantity : 0;
        existing.quantity += addQty;

        existing = calculateItemTotals(existing);

        next[existingIdx] = existing;

        // Remove current row or clear if it's the only one
        if (next.length > 1) {
          next.splice(idx, 1);
        } else {
          next[idx] = emptyItem();
        }
        return next;
      }

      // Normal selection for a new row
      const next = [...prev];
      const current = next[idx];
      let newItem: ApiPOItem = {
        ...current,
        sku: product.sku,
        productName: formatNameWithWeight(product.name, product.weight),
        unitCost: product.basePrice,
        uom: product.productUoms?.[0]?.uom || wholesaleInfo?.uom,
        uomType: product.productUoms?.[0]?.uomType || wholesaleInfo?.uomType,
        qoh: qoh,
        quantity: current.quantity > 0 ? current.quantity : 0,
      };
      newItem = calculateItemTotals(newItem);
      next[idx] = newItem;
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
  const removeItem = (idx: number) => { if (items.length > 1) setItems(prev => prev.filter((_, i) => i !== idx)); };

  const rawTotal = items.reduce((s, i) => s + (i.total || 0), 0);
  
  let subtotal = 0;
  let gstAmount = 0;
  let grandTotal = 0;

  if (selectedVendor?.gstType === 'EXCLUSIVE') {
    subtotal = rawTotal;
    gstAmount = subtotal * (gstPercentage / 100);
    grandTotal = subtotal + gstAmount;
  } else if (selectedVendor?.gstType === 'INCLUSIVE') {
    grandTotal = rawTotal;
    subtotal = grandTotal / (1 + gstPercentage / 100);
    gstAmount = grandTotal - subtotal;
  } else {
    subtotal = rawTotal;
    grandTotal = rawTotal;
    gstAmount = 0;
  }

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!tranDate) newErrors.tranDate = 'Tran date is required';
    if (!deliveryDate) newErrors.deliveryDate = 'Delivery date is required';
    if (!vendorId) newErrors.vendorId = 'Vendor is required';
    if (advancedStockManagement) {
      if (!locationId) newErrors.locationId = 'Required';
      if (!deliveryLocationId) newErrors.deliveryLocationId = 'Required';
    }

    const validItems = items.filter(i => i.sku.trim() || i.productName.trim());
    if (validItems.length === 0) {
      newErrors.items = 'At least one item is required';
    } else {
      validItems.forEach((item, idx) => {
        if (!item.sku) {
          newErrors[`item_${idx}_sku`] = 'SKU is required';
        } else {
          const existsInList = productList.some(p => p.sku.toLowerCase() === item.sku.toLowerCase());
          const existsInCache = selectedProductsCache[item.sku] !== undefined;
          const existsInOriginal = purchaseOrder?.items.some(i => i.sku.toLowerCase() === item.sku.toLowerCase());
          if (!existsInList && !existsInCache && !existsInOriginal) newErrors[`item_${idx}_sku`] = 'Invalid SKU';
        }
        if (!item.uom) newErrors[`item_${idx}_uom`] = 'UOM Req';
        if (!item.uomType) newErrors[`item_${idx}_uomType`] = 'Type Req';
        if (Number(item.quantity) <= 0) newErrors[`item_${idx}_qty`] = 'Qty > 0';
      });
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const submitPO = (targetStatus: 'OPEN' | 'HOLD') => {
    if (!validate()) return;

    const payload: Record<string, any> = {
      tranNo: tranNo,
      tranDate,
      deliveryDate,
      referenceNo: referenceNo || undefined,
      currencyCode,
      conversionRate: parseFloat(conversionRate) || 1,
      taxClass,
      vendorId: Number(vendorId),
      locationId: advancedStockManagement ? Number(locationId) : null,
      deliveryLocationId: advancedStockManagement ? Number(deliveryLocationId) : null,
      status: targetStatus,
      items: items.filter(i => i.sku || i.productName).map(i => ({
        ...i,
        quantity: Number(i.quantity),
        focQuantity: Number(i.focQuantity),
        unitCost: Number(i.unitCost),
        discount: Number(i.discount),
        sellingPrice: Number(i.sellingPrice),
        qoh: Number(i.qoh),
        netPrice: Number(i.netPrice),
        total: Number(i.total),
      })),
    };
    setStatus(targetStatus);
    setIsEditingHold(false);
    onSubmit(payload);
  };

  const inputCls = "w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500";
  const readonlyCls = `${inputCls} bg-gray-50 text-gray-600`;
  const isHold = status === 'HOLD';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={purchaseOrder ? `Edit – ${purchaseOrder.tranNo}` : 'New Purchase Order'}
      maxWidth="max-w-7xl"
    >
      <div className="space-y-6">
        <section>
          <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Purchase Order Information</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Tran No</label>
              <input
                type="text"
                required={!purchaseOrder && autoGenPOCode ? false : true}
                disabled={!purchaseOrder && autoGenPOCode}
                value={tranNo}
                maxLength={50}
                onChange={(e) => setTranNo(e.target.value)}
                className={!purchaseOrder && autoGenPOCode ? 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-100 text-gray-500' : 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm disabled:opacity-50'}
                readOnly={autoGenPOCode}
                placeholder={!purchaseOrder && autoGenPOCode ? 'Auto-generated' : 'e.g., PO202603100001'}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Status</label>
              <div className={`px-3 py-2 border rounded-lg text-xs font-bold ${isEditingHold && status === 'OPEN' ? 'bg-orange-50 border-orange-200 text-orange-700' : isHold ? 'bg-orange-50 border-orange-200 text-orange-700' : 'bg-green-50 border-green-200 text-green-700'}`}>
                {isEditingHold && status === 'OPEN' ? 'HOLD' : status}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Tran Date</label>
              <input type="date" value={tranDate} disabled={isHold} onChange={e => { setTranDate(e.target.value); setErrors(p => ({ ...p, tranDate: '' })); }} className={`${inputCls} ${errors.tranDate ? 'border-red-500 ring-1 ring-red-500' : ''}`} required />
              {errors.tranDate && <p className="text-[10px] text-red-500 mt-1">{errors.tranDate}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Delivery Date</label>
              <input type="date" value={deliveryDate} disabled={isHold} onChange={e => { setDeliveryDate(e.target.value); setErrors(p => ({ ...p, deliveryDate: '' })); }} className={`${inputCls} ${errors.deliveryDate ? 'border-red-500 ring-1 ring-red-500' : ''}`} required />
              {errors.deliveryDate && <p className="text-[10px] text-red-500 mt-1">{errors.deliveryDate}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Reference No</label>
              <input type="text" value={referenceNo} disabled={isHold} maxLength={100} onChange={e => setReferenceNo(e.target.value)} placeholder="Optional" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Currency</label>
              <select value={currencyCode} disabled={isHold} onChange={e => setCurrencyCode(e.target.value)} className={inputCls}>
                {CURRENCIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Conversion Rate</label>
              <input type="number" step="0.00000001" value={conversionRate} disabled={isHold} onChange={e => {
                if (e.target.value.length <= 15) setConversionRate(e.target.value);
              }} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Tax Class</label>
              <select value={taxClass} disabled={isHold} onChange={e => setTaxClass(e.target.value)} className={inputCls}>
                {TAX_CLASSES.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
          </div>
        </section>

        <section>
          <div className="flex items-center gap-2 mb-3">
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Vendor Information</h3>
            {selectedVendor && (
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${selectedVendor.gstType === 'INCLUSIVE' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                GST {selectedVendor.gstType}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Vendor <span className="text-red-500">*</span></label>
              <select required value={vendorId} disabled={isHold} onChange={e => { setVendorId(Number(e.target.value) || ''); setErrors(prev => ({ ...prev, vendorId: '' })); }} className={`${inputCls} ${errors.vendorId ? 'border-red-500 ring-1 ring-red-500' : ''}`}>
                <option value="">— Select vendor —</option>
                {vendors.map(v => <option key={v.id} value={v.id}>{v.code} – {v.name}</option>)}
              </select>
              {errors.vendorId && <p className="text-[10px] text-red-500 mt-1">{errors.vendorId}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Vendor Name</label>
              <input type="text" readOnly value={selectedVendor?.name ?? ''} className={readonlyCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Phone</label>
              <input type="text" readOnly value={selectedVendor?.phone ?? ''} className={readonlyCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Email</label>
              <input type="text" readOnly value={selectedVendor?.email ?? ''} className={readonlyCls} />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-500 mb-1">Address</label>
              <input type="text" readOnly value={selectedVendor?.address ?? ''} className={readonlyCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Country</label>
              <input type="text" readOnly value={selectedVendor?.country ?? ''} className={readonlyCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Zip / Postal Code</label>
              <input type="text" readOnly value={selectedVendor?.zipCode ?? ''} className={readonlyCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">GST Type</label>
              <input type="text" readOnly value={selectedVendor?.gstType ?? ''} className={readonlyCls} />
            </div>
          </div>
        </section>

        {/* Delivery Information Section - Only show if Advanced Stock Management is enabled */}
        {advancedStockManagement && (
          <section>
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Delivery Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Location <span className="text-red-500">*</span></label>
                <select required value={locationId} disabled={isHold} onChange={e => { setLocationId(Number(e.target.value) ?? ''); setErrors(prev => ({ ...prev, locationId: '' })); }} className={`${inputCls} ${errors.locationId ? 'border-red-500 ring-1 ring-red-500' : ''}`}>
                  <option value="">— Select location —</option>
                  {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
                {errors.locationId && <p className="text-[10px] text-red-500 mt-1">{errors.locationId}</p>}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Delivery Location <span className="text-red-500">*</span></label>
                <select required value={deliveryLocationId} disabled={isHold} onChange={e => { setDeliveryLocationId(Number(e.target.value) ?? ''); setErrors(prev => ({ ...prev, deliveryLocationId: '' })); }} className={`${inputCls} ${errors.deliveryLocationId ? 'border-red-500 ring-1 ring-red-500' : ''}`}>
                  <option value="">— Select delivery location —</option>
                  {locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
                {errors.deliveryLocationId && <p className="text-[10px] text-red-500 mt-1">{errors.deliveryLocationId}</p>}
              </div>
            </div>
          </section>
        )}

        <section>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Item Details</h3>
              {errors.items && <span className="text-[10px] font-medium text-red-500 px-2 py-0.5 bg-red-50 rounded-full">{errors.items}</span>}
            </div>
            <button type="button" onClick={addItem} disabled={isHold} className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-blue-600 hover:bg-blue-50 rounded-lg disabled:opacity-40">
              <Plus className="h-4 w-4" /> Add line
            </button>
          </div>
          <div className="overflow-x-auto border border-gray-200 rounded-lg min-h-[150px] pb-10">
            <table className="min-w-[1500px] text-sm table-fixed">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-48">SKU</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-48">Product Name</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-48">Description</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-24">UOM</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-24">UOM Type</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-24">Qty</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-24">FOC</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-24">Unit Cost</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-24">Disc %</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-24">Selling</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-left w-24">QOH</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-right w-28">Net Price</th>
                  <th className="px-3 py-2 text-xs font-semibold text-gray-500 text-right w-32">Total</th>
                  <th className="px-3 py-2 text-right w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item, idx) => {
                  const itemProduct = selectedProductsCache[item.sku] || productList.find(p => p.sku === item.sku);
                  const allProductUoms = itemProduct?.productUoms || [];

                  let rowUoms = uomOptions;
                  let rowUomTypes = uomTypeOptions;

                  if (allProductUoms.length > 0) {
                    rowUoms = Array.from(new Set(allProductUoms.map((u: any) => u.uom).filter(Boolean)));
                    rowUomTypes = Array.from(new Set(allProductUoms.map((u: any) => u.uomType).filter(Boolean)));
                  }

                  if (item.uom && !rowUoms.includes(item.uom)) rowUoms = [...rowUoms, item.uom];
                  if (item.uomType && !rowUomTypes.includes(item.uomType as string)) rowUomTypes = [...rowUomTypes, item.uomType as string];

                  return (
                    <tr key={idx} className="hover:bg-gray-50/50">
                      <td className="px-3 py-3 relative align-top">
                        <div className="relative">
                          <input
                            type="text"
                            value={item.sku}
                            disabled={isHold}
                            maxLength={50}
                            onChange={e => { updateItem(idx, 'sku', e.target.value); setErrors(prev => ({ ...prev, [`item_${idx}_sku`]: '' })); }}
                            onKeyDown={e => handleSearchKeyDown(e, idx)}
                            className={`w-full pl-7 pr-2 py-1.5 border rounded text-xs focus:ring-1 outline-none ${errors[`item_${idx}_sku`] ? 'border-red-500 ring-1 ring-red-500' : 'border-gray-200 focus:ring-blue-500'} disabled:bg-gray-50`}
                            placeholder="Search SKU"
                          />
                          <Search className="h-3 w-3 text-gray-400 absolute left-2 top-1/2 -translate-y-1/2" />
                        </div>
                        {itemSearch?.idx === idx && itemSearch.field === 'sku' && itemSearch.text.length >= 2 && (
                          <div ref={dropdownRef} className="absolute z-[60] left-3 mt-1 w-[calc(100%-1.5rem)] bg-white border border-gray-200 rounded-lg shadow-xl max-h-48 overflow-y-auto">
                            {searchingProducts ? (
                              <div className="px-3 py-4 text-center">
                                <Loader2 className="w-5 h-5 text-blue-500 animate-spin mx-auto mb-2" />
                                <p className="text-[10px] text-gray-500">Searching products...</p>
                              </div>
                            ) : (
                              <>
                                {productList.map(p => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => selectProduct(idx, p)}
                                    className="w-full px-3 py-2 text-left text-xs hover:bg-blue-50 flex flex-col border-b border-gray-50 last:border-0"
                                  >
                                    <div className="flex justify-between items-center w-full">
                                      <span className="font-bold text-blue-600 group-hover:text-blue-700">{p.sku}</span>
                                      <span className="text-[10px] text-gray-400 truncate ml-2">{formatNameWithWeight(p.name, p.weight)}</span>
                                    </div>
                                  </button>
                                ))}
                                {productList.length === 0 && (
                                  <div className="px-3 py-4 text-center">
                                    <p className="text-xs text-gray-400 italic">No products found for "{itemSearch.text}"</p>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 relative align-top">
                        <input
                          type="text"
                          value={item.productName}
                          disabled={isHold}
                          maxLength={255}
                          onChange={e => updateItem(idx, 'productName', e.target.value)}
                          onKeyDown={e => handleSearchKeyDown(e, idx)}
                          className="w-full px-2 py-1.5 border border-gray-200 rounded text-xs focus:ring-1 outline-none focus:ring-blue-500 disabled:bg-gray-50"
                          placeholder="Search Name"
                        />
                        {itemSearch?.idx === idx && itemSearch.field === 'productName' && itemSearch.text.length >= 2 && (
                          <div ref={dropdownRef} className="absolute z-[60] left-3 mt-1 w-[calc(100%-1.5rem)] bg-white border border-gray-200 rounded-lg shadow-xl max-h-48 overflow-y-auto">
                            {searchingProducts ? (
                              <div className="px-3 py-4 text-center">
                                <Loader2 className="w-5 h-5 text-blue-500 animate-spin mx-auto mb-2" />
                                <p className="text-[10px] text-gray-500">Searching products...</p>
                              </div>
                            ) : (
                              <>
                                {productList.map(p => (
                                  <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => selectProduct(idx, p)}
                                    className="w-full px-3 py-2 text-left text-xs hover:bg-blue-50 flex flex-col border-b border-gray-50 last:border-0"
                                  >
                                    <div className="flex justify-between items-center w-full">
                                      <span className="text-[10px] font-bold text-blue-600 group-hover:text-blue-700">{p.sku}</span>
                                      <span className="text-xs text-gray-700 truncate ml-2 font-medium">{formatNameWithWeight(p.name, p.weight)}</span>
                                    </div>
                                  </button>
                                ))}
                                {productList.length === 0 && (
                                  <div className="px-3 py-4 text-center">
                                    <p className="text-xs text-gray-400 italic">No products found for "{itemSearch.text}"</p>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top"><input type="text" value={item.description ?? ''} disabled={isHold} maxLength={1000} onChange={e => updateItem(idx, 'description', e.target.value)} className="w-full px-2 py-1.5 border border-gray-200 rounded text-xs disabled:bg-gray-50" /></td>
                      <td className="px-3 py-3 align-top relative">
                        <select value={item.uom} disabled={isHold} onChange={e => { updateItem(idx, 'uom', e.target.value); setErrors(prev => ({ ...prev, [`item_${idx}_uom`]: '' })); }} className={`w-full px-1 py-1.5 border rounded text-xs ${errors[`item_${idx}_uom`] ? 'border-red-500 ring-1 ring-red-500' : 'border-gray-200'} disabled:bg-gray-50`}>
                          <option value="">Select UOM</option>
                          {rowUoms.map(u => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-3 align-top relative">
                        <select value={item.uomType} disabled={isHold} onChange={e => { updateItem(idx, 'uomType', e.target.value); setErrors(prev => ({ ...prev, [`item_${idx}_uomType`]: '' })); }} className={`w-full px-1 py-1.5 border rounded text-xs ${errors[`item_${idx}_uomType`] ? 'border-red-500 ring-1 ring-red-500' : 'border-gray-200'} disabled:bg-gray-50`}>
                          <option value="">Select Type</option>
                          {rowUomTypes.map((ut: string) => (
                            <option key={ut} value={ut}>
                              {ut.replace('ONE_X_ONE', '1x1')
                                .replace('ONE_X_FIVE', '1x5')
                                .replace('ONE_X_TEN', '1x10')
                                .replace('ONE_X_TWELVE', '1x12')
                                .replace('ONE_X_TWENTY_FOUR', '1x24')
                                .replace('ONE_X_TWENTY', '1x20')
                                .replace('ONE_X_THIRTY', '1x30')
                                .replace('ONE_X_FIFTY', '1x50')}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-3 text-right align-top relative">
                        <input
                          type="number"
                          value={item.quantity || ''}
                          disabled={isHold}
                          max="999999"
                          onChange={e => {
                            if (e.target.value.length <= 10) {
                              updateItem(idx, 'quantity', Number(e.target.value));
                              setErrors(prev => ({ ...prev, [`item_${idx}_qty`]: '' }));
                            }
                          }}
                          className={`w-full px-2 py-1.5 border rounded text-xs text-right ${errors[`item_${idx}_qty`] ? 'border-red-500 ring-1 ring-red-500' : 'border-gray-200 focus:outline-none focus:ring-1 focus:ring-blue-500'} disabled:bg-gray-50`}
                        />
                      </td>
                      <td className="px-3 py-3 text-right align-top"><input type="number" value={item.focQuantity || ''} max="999999" disabled={isHold} onChange={e => {
                        if (e.target.value.length <= 10) updateItem(idx, 'focQuantity', Number(e.target.value));
                      }} className="w-full px-2 py-1.5 border border-gray-200 rounded text-xs text-right disabled:bg-gray-50" /></td>
                      <td className="px-3 py-3 text-right align-top"><input type="number" step="0.01" value={item.unitCost || ''} max="999999" disabled={isHold} onChange={e => {
                        if (e.target.value.length <= 10) updateItem(idx, 'unitCost', Number(e.target.value));
                      }} className="w-full px-2 py-1.5 border border-gray-200 rounded text-xs text-right disabled:bg-gray-50" /></td>
                      <td className="px-3 py-3 text-right align-top"><input type="number" value={item.discount || ''} max="100" disabled={isHold} onChange={e => {
                        if (e.target.value.length <= 3) updateItem(idx, 'discount', Number(e.target.value));
                      }} className="w-full px-2 py-1.5 border border-gray-200 rounded text-xs text-right disabled:bg-gray-50" /></td>
                      <td className="px-3 py-3 text-right align-top"><input type="number" step="0.01" value={item.sellingPrice || ''} max="999999" disabled={isHold} onChange={e => {
                        if (e.target.value.length <= 10) updateItem(idx, 'sellingPrice', Number(e.target.value));
                      }} className="w-full px-2 py-1.5 border border-gray-200 rounded text-xs text-right disabled:bg-gray-50" /></td>
                      <td className="px-3 py-3 text-right align-top"><input type="number" readOnly value={item.qoh || 0} className="w-full px-2 py-1.5 bg-gray-50 border border-gray-200 rounded text-xs text-right" /></td>
                      <td className="px-3 py-3 text-right text-gray-600 tabular-nums align-top pt-5">{item.netPrice.toFixed(2)}</td>
                      <td className="px-3 py-3 text-right font-medium tabular-nums align-top pt-5">{item.total.toFixed(2)}</td>
                      <td className="px-3 py-3 align-top pt-4 text-right">
                        <button type="button" onClick={() => removeItem(idx)} disabled={items.length <= 1 || isHold} className="p-1 text-gray-400 hover:text-red-600 disabled:opacity-40 transition-colors">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex justify-end">
            <div className="w-64 space-y-2 p-4 bg-gray-50 rounded-xl border border-gray-100">
              <div className="flex justify-between text-xs text-gray-500">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium">{formatCurrency(subtotal)}</span>
              </div>
              {selectedVendor && selectedVendor.gstType !== 'NONE' && (
                <div className="flex justify-between text-xs text-gray-500">
                  <span>GST ({gstPercentage}%) {selectedVendor.gstType === 'INCLUSIVE' ? '(Incl.)' : '(Excl.)'}</span>
                  <span className="tabular-nums font-medium">{formatCurrency(gstAmount)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-gray-200 flex justify-between items-center">
                <span className="text-sm font-bold text-gray-900">Grand Total</span>
                <span className="text-lg font-extrabold text-blue-600 tabular-nums">
                  {formatCurrency(grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </section>

        <div className="flex gap-3 pt-2 border-t border-gray-200">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 transition-colors">
            Cancel
          </button>

          {isHold ? (
            <button
              type="button"
              onClick={() => setStatus('OPEN')}
              disabled={saving}
              className="flex-[2] flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-60 transition-colors shadow-sm"
            >
              Edit
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => submitPO('HOLD')}
                disabled={saving}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-medium hover:bg-orange-600 disabled:opacity-60 transition-colors shadow-sm"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Hold
              </button>

              {/*
                Save logic:
                - If NEW PO (no purchaseOrder): Show Save
                - If EXISTING PO (originally OPEN): Hide Save (as per "don't show edit... when status is open")
                - If EXISTING PO (originally HOLD): Show Save (because we are in EditingHold mode)
              */}
              {(!purchaseOrder || isEditingHold) && (
                <button
                  type="button"
                  onClick={() => submitPO('OPEN')}
                  disabled={saving}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-60 transition-colors shadow-sm"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
