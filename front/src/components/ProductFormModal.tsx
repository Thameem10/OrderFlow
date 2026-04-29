import { useState, useEffect, FormEvent } from 'react';
import { Modal } from './Modal';
import { Product } from '../types';
import { api } from '../services/api';
import { Loader2, Upload, X } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { getImageUrl } from '../utils/format';

export interface ApiLocation {
  id: number;
  name: string;
}

interface ProductFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (product: Omit<Product, 'id'>) => void;
  product?: Product;
  categories?: { id: string; name: string; status?: string }[];
  brands?: { id: string; name: string; status?: string }[];
  locations?: ApiLocation[];
  locationsLoading?: boolean;
  nextProductSku?: string;
}

export function ProductFormModal({
  isOpen,
  onClose,
  onSubmit,
  product,
  categories = [],
  brands = [],
  locations = [],
  locationsLoading = false,
  nextProductSku,
}: ProductFormModalProps) {
  const { autoGenProductCode, advancedStockManagement } = useSettings();
  const getInitialForm = () => ({
    name: product?.name || '',
    sku: product ? product.sku : (nextProductSku || ''),
    categoryId: product?.categoryId || '',
    brandId: product?.brandId || '',
    weight: product?.weight?.toString() || '',
    basePrice: product?.basePrice?.toString() || '',
    promoPrice: product?.promoPrice?.toString() || '',
    hotSelling: product?.hotSelling || false,
    status: product?.status || 'ACTIVE',
    imageUrl: product?.imageUrl || '',
    quantity: product?.quantity?.toString() || '0',
    // Wholesale fields
    wholesaleSellingPrice: product?.wholesaleSellingPrice?.toString() || '',
    wholesaleQuantity: product?.wholesaleQuantity?.toString() || '',
    wholesaleLocation: product?.wholesaleLocation || '',
  });

  const formatType = (t: string) => t
    ? t.replace('ONE_X_ONE', '1x1')
      .replace('ONE_X_FIVE', '1x5')
      .replace('ONE_X_TEN', '1x10')
      .replace('ONE_X_TWELVE', '1x12')
      .replace('ONE_X_TWENTY_FOUR', '1x24')
      .replace('ONE_X_TWENTY', '1x20')
      .replace('ONE_X_THIRTY', '1x30')
      .replace('ONE_X_FIFTY', '1x50')
    : t;

  const [productUoms, setProductUoms] = useState<{ id?: number; uom: string; uomType: string; sellingPrice: string; quantity: string }[]>(
    product?.productUoms?.length ? product.productUoms.map(pu => ({
      ...pu,
      uomType: formatType(pu.uomType),
      sellingPrice: '',
      quantity: ''
    })) : [{ uom: '', uomType: '', sellingPrice: '', quantity: '' }]
  );

  const [formData, setFormData] = useState(getInitialForm);
  // Dynamic stock keyed by location name
  const [uomOptions, setUomOptions] = useState<string[]>([]);
  const [uomTypeOptions, setUomTypeOptions] = useState<string[]>([]);
  const [stockByLocation, setStockByLocation] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const UOM_MULTIPLIERS: Record<string, number> = {
    '1x1': 1,
    'ONE_X_ONE': 1,
    '1x5': 5,
    'ONE_X_FIVE': 5,
    '1x10': 10,
    'ONE_X_TEN': 10,
    '1x12': 12,
    'ONE_X_TWELVE': 12,
    '1x20': 20,
    'ONE_X_TWENTY': 20,
    '1x24': 24,
    'ONE_X_TWENTY_FOUR': 24,
    '1x30': 30,
    'ONE_X_THIRTY': 30,
    '1x50': 50,
    'ONE_X_FIFTY': 50,
  };

  // Reset form whenever product changes or modal opens
  useEffect(() => {
    setFormData(getInitialForm());
    setErrors({});

    // Fetch wholesale data for all UOMs if in edit mode
    if (product?.id && isOpen) {
      api.wholesalePrices.getForProductAll(Number(product.id))
        .then(prices => {
          if (product.productUoms?.length) {
            setProductUoms(product.productUoms.map(pu => {
              const wp = prices.find(p => p.uom === pu.uom && p.uomType === formatType(pu.uomType));
              return {
                ...pu,
                uomType: formatType(pu.uomType),
                sellingPrice: wp?.sellingPrice?.toString() || '',
                quantity: wp?.quantity?.toString() || ''
              };
            }));
          }
        })
        .catch(err => console.error('Failed to load wholesale prices:', err));
    } else {
      setProductUoms([{ uom: '', uomType: '', sellingPrice: '', quantity: '' }]);
    }

    // Seed stock values from existing product stock
    const initial: Record<string, string> = {};
    if (product?.stock) {
      Object.entries(product.stock).forEach(([k, v]) => {
        initial[k] = String(v ?? 0);
      });
    }
    setStockByLocation(initial);
  }, [product?.id, isOpen, nextProductSku]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-calculate selling prices for each UOM row
  useEffect(() => {
    const base = parseFloat(formData.basePrice);
    if (isNaN(base)) return;

    setProductUoms(prev => prev.map(pu => {
      const multiplier = UOM_MULTIPLIERS[pu.uomType || ''];
      if (multiplier) {
        return {
          ...pu,
          sellingPrice: (base * multiplier).toFixed(2)
        };
      }
      return pu;
    }));
  }, [formData.basePrice]);

  // When locations load for the first time, add missing keys with default 0
  useEffect(() => {
    // Fetch enums only
    api.wholesalePrices.getEnums().then(enums => {
      setUomOptions(enums.uom);
      setUomTypeOptions(enums.uomType);
    }).catch(err => console.error('Failed to fetch enums', err));
  }, []);

  // When locations are fetched, initialize stock for new locations
  useEffect(() => {
    if (!locations.length) return;
    setStockByLocation(prev => {
      const next = { ...prev };
      locations.forEach(loc => {
        if (!(loc.name in next)) next[loc.name] = '0';
      });
      return next;
    });
  }, [locations]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'number' && value.length > 10) return;
    const checked = (e.target as HTMLInputElement).checked;
    setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    if (errors[name]) setErrors(prev => { const n = { ...prev }; delete n[name]; return n; });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('Product image size must be less than 5MB');
      return;
    }

    setImageFile(file);

    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData(prev => ({
        ...prev,
        imageUrl: reader.result as string
      }));
    };
    reader.readAsDataURL(file);
  };



  const validate = () => {
    const newErrors: Record<string, string> = {};
    const autoGenSku = !product && autoGenProductCode;
    if (!formData.name.trim()) newErrors.name = 'Product name is required';
    if (!formData.sku.trim() && !autoGenSku) newErrors.sku = 'SKU is required';
    if (!formData.categoryId) newErrors.categoryId = 'Category is required';
    if (!formData.brandId) newErrors.brandId = 'Brand is required';
    if (!formData.weight || parseFloat(formData.weight) <= 0) newErrors.weight = 'Weight must be greater than 0';
    if (!formData.basePrice || parseFloat(formData.basePrice) <= 0) newErrors.basePrice = 'Base price must be greater than 0';
    if (formData.promoPrice && parseFloat(formData.promoPrice) >= parseFloat(formData.basePrice))
      newErrors.promoPrice = 'Promo price must be less than base price';

    // Product UOM & Wholesale Details Validation
    if (productUoms.length === 0) {
      newErrors.uom_general = 'At least one UOM is required';
    } else {
      productUoms.forEach((pu, idx) => {
        if (!pu.uom) newErrors[`uom_${idx}`] = 'required';
        if (!pu.uomType) newErrors[`uomType_${idx}`] = 'required';
        if (!pu.sellingPrice || parseFloat(pu.sellingPrice) <= 0) newErrors[`price_${idx}`] = 'required';
        if (!pu.quantity || parseInt(pu.quantity) <= 0) newErrors[`qty_${idx}`] = 'required';
      });
    }

    if (!advancedStockManagement && (!formData.quantity || parseInt(formData.quantity) < 0)) {
      newErrors.quantity = 'Quantity is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsUploading(true);

    try {
      let imageUploadsData = undefined;
      let finalImageUrl = formData.imageUrl.trim() || undefined;

      if (imageFile) {
        const paths = await api.upload.product(imageFile);
        imageUploadsData = paths;
        finalImageUrl = paths['original'] || paths['medium'] || finalImageUrl;
      }

      // Build stock record from dynamic location inputs
      const stock: Record<string, number> = {};
      Object.entries(stockByLocation).forEach(([name, val]) => {
        stock[name] = parseInt(val) || 0;
      });

      const productData: any = {
        name: formData.name.trim(),
        sku: formData.sku.trim(),
        categoryId: formData.categoryId,
        brandId: formData.brandId,
        weight: parseFloat(formData.weight),
        basePrice: parseFloat(formData.basePrice),
        promoPrice: formData.promoPrice ? parseFloat(formData.promoPrice) : undefined,
        stock,
        hotSelling: formData.hotSelling,
        status: formData.status as 'ACTIVE' | 'INACTIVE',
        imageUrl: finalImageUrl,
        imageUploads: imageUploadsData,
        productUoms: productUoms.filter(u => u.uom && u.uomType),
        quantity: !advancedStockManagement ? parseInt(formData.quantity) || 0 : 0,
      };

      onSubmit(productData);
      onClose();
      setImageFile(null);
    } catch (err) {
      console.error('Failed to upload image', err);
      // Let the user know somehow, or continue without image
      alert('Failed to upload product image');
    } finally {
      setIsUploading(false);
    }
  };

  const inputCls = (err?: string) =>
    `w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${err ? 'border-red-500' : 'border-gray-300'}`;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={product ? 'Edit Product' : 'Add New Product'} maxWidth="max-w-4xl">
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">

          {/* Basic Information Section */}
          <div className="md:col-span-2">
            <h3 className="text-sm font-semibold text-gray-900 border-b pb-2 mb-2">Basic Information</h3>
          </div>

          {/* Product Name */}
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Product Name <span className="text-red-500">*</span>
            </label>
            <input type="text" name="name" value={formData.name} onChange={handleChange}
              maxLength={255}
              className={inputCls(errors.name)} placeholder="e.g., Jasmine Rice 5kg" />
            {errors.name && <p className="mt-1 text-sm text-red-500">{errors.name}</p>}
          </div>

          {/* SKU */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              SKU <span className="text-red-500">*</span>
            </label>
            <input type="text" name="sku" value={formData.sku} onChange={handleChange}
              required={!product && autoGenProductCode ? false : true}
              disabled={!product && autoGenProductCode}
              maxLength={50}
              className={`${inputCls(errors.sku)} disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed`}
              placeholder={(!product && autoGenProductCode) ? 'Auto-generated' : 'e.g., 100001'}
              readOnly={autoGenProductCode} />
            {errors.sku && <p className="mt-1 text-sm text-red-500">{errors.sku}</p>}
          </div>

          {/* Category */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Category <span className="text-red-500">*</span>
            </label>
            <select name="categoryId" value={formData.categoryId} onChange={handleChange}
              className={inputCls(errors.categoryId)}>
              <option value="">Select Category</option>
              {categories.filter(c => c.status !== 'INACTIVE').map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            {errors.categoryId && <p className="mt-1 text-sm text-red-500">{errors.categoryId}</p>}
          </div>

          {/* Brand */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Brand <span className="text-red-500">*</span>
            </label>
            <select name="brandId" value={formData.brandId} onChange={handleChange}
              className={inputCls(errors.brandId)}>
              <option value="">Select Brand</option>
              {brands.filter(b => b.status !== 'INACTIVE').map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            {errors.brandId && <p className="mt-1 text-sm text-red-500">{errors.brandId}</p>}
          </div>

          {/* Weight */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Weight (kg) <span className="text-red-500">*</span>
            </label>
            <input type="number" name="weight" value={formData.weight} onChange={handleChange}
              step="0.01" min="0" max="99999" className={inputCls(errors.weight)} placeholder="e.g., 5" />
            {errors.weight && <p className="mt-1 text-sm text-red-500">{errors.weight}</p>}
          </div>

          {/* Base Price */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Base Price (SGD) <span className="text-red-500">*</span>
            </label>
            <input type="number" name="basePrice" value={formData.basePrice} onChange={handleChange}
              step="0.01" min="0" max="999999" className={inputCls(errors.basePrice)} placeholder="e.g., 16.90" />
            {errors.basePrice && <p className="mt-1 text-sm text-red-500">{errors.basePrice}</p>}
          </div>

          {/* Promo Price */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Promo Price (SGD)</label>
            <input type="number" name="promoPrice" value={formData.promoPrice} onChange={handleChange}
              step="0.01" min="0" max="999999" className={inputCls(errors.promoPrice)} placeholder="Optional" />
            {errors.promoPrice && <p className="mt-1 text-sm text-red-500">{errors.promoPrice}</p>}
          </div>

          {/* Product UOM & Wholesale Details Section */}
          <div className="md:col-span-2 mt-4">
            <h3 className="text-sm font-semibold text-gray-900 border-b pb-2 mb-2 flex items-center gap-1">
              Wholesale Details <span className="text-red-500">*</span>
            </h3>
            {productUoms.map((pu, idx) => (
              <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end mb-6 p-4 border rounded-lg bg-gray-50/50 ">
                <div className="md:col-span-3">
                  <label className="text-xs font-medium text-gray-700 mb-1 flex items-center gap-1">UOM {errors[`uom_${idx}`] && <span className="text-red-500 text-[10px]">({errors[`uom_${idx}`]})</span>}</label>
                  <select
                    value={pu.uom}
                    onChange={(e) => {
                      const newUoms = [...productUoms];
                      newUoms[idx].uom = e.target.value;
                      if (errors[`uom_${idx}`]) setErrors(prev => { const n = { ...prev }; delete n[`uom_${idx}`]; return n; });
                      setProductUoms(newUoms);
                    }}
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm ${errors[`uom_${idx}`] ? 'border-red-500' : 'border-gray-300'}`}
                  >
                    <option value="">Select UOM</option>
                    {uomOptions.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="text-xs font-medium text-gray-700 mb-1 flex items-center gap-1">UOM Type {errors[`uomType_${idx}`] && <span className="text-red-500 text-[10px]">({errors[`uomType_${idx}`]})</span>}</label>
                  <select
                    value={pu.uomType}
                    onChange={(e) => {
                      const newUoms = [...productUoms];
                      newUoms[idx].uomType = e.target.value;

                      // Recalculate selling price for this row if basePrice exists
                      const base = parseFloat(formData.basePrice);
                      const multiplier = UOM_MULTIPLIERS[e.target.value || ''];
                      if (!isNaN(base) && multiplier) {
                        newUoms[idx].sellingPrice = (base * multiplier).toFixed(2);
                      }

                      if (errors[`uomType_${idx}`]) setErrors(prev => { const n = { ...prev }; delete n[`uomType_${idx}`]; return n; });
                      setProductUoms(newUoms);
                    }}
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm ${errors[`uomType_${idx}`] ? 'border-red-500' : 'border-gray-300'}`}
                  >
                    <option value="">Select Type</option>
                    {uomTypeOptions.map(ut => (
                      <option key={ut} value={ut}>
                        {formatType(ut)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="text-xs font-medium text-gray-700 mb-1 flex items-center gap-1">
                    Selling Price {errors[`price_${idx}`] && <span className="text-red-500 text-[10px]">({errors[`price_${idx}`]})</span>}
                  </label>
                  <input
                    type="number"
                    value={pu.sellingPrice}
                    onChange={(e) => {
                      const newUoms = [...productUoms];
                      newUoms[idx].sellingPrice = e.target.value;
                      if (errors[`price_${idx}`]) setErrors(prev => { const n = { ...prev }; delete n[`price_${idx}`]; return n; });
                      setProductUoms(newUoms);
                    }}
                    step="0.01"
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-gray-50 ${errors[`price_${idx}`] ? 'border-red-500' : 'border-gray-300'}`}
                    placeholder="0.00"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-xs font-medium text-gray-700 mb-1 flex items-center gap-1">
                    Quantity {errors[`qty_${idx}`] && <span className="text-red-500 text-[10px]">({errors[`qty_${idx}`]})</span>}
                  </label>
                  <input
                    type="number"
                    value={pu.quantity}
                    onChange={(e) => {
                      const newUoms = [...productUoms];
                      newUoms[idx].quantity = e.target.value;
                      if (errors[`qty_${idx}`]) setErrors(prev => { const n = { ...prev }; delete n[`qty_${idx}`]; return n; });
                      setProductUoms(newUoms);
                    }}
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm ${errors[`qty_${idx}`] ? 'border-red-500' : 'border-gray-300'}`}
                    placeholder="0"
                  />
                </div>
                <div className="md:col-span-2 flex justify-start">
                  <button
                    type="button"
                    onClick={() => setProductUoms(productUoms.filter((_, i) => i !== idx))}
                    className="px-3 py-2 text-red-600 hover:bg-red-50 rounded-lg text-sm transition-colors border border-transparent hover:border-red-200"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
            {errors.uom_general && <p className="mt-1 text-sm text-red-500">{errors.uom_general}</p>}
            <button
              type="button"
              onClick={() => setProductUoms([...productUoms, { uom: '', uomType: '', sellingPrice: '', quantity: '' }])}
              className="mt-1 text-sm text-blue-600 hover:text-blue-800 font-medium transition-colors"
            >
              + Add Wholesale Details
            </button>
          </div>

          {/*Location */}
          {/* <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
            <select name="wholesaleLocation" value={formData.wholesaleLocation} onChange={handleChange} className={inputCls(errors.wholesaleLocation)}>
              <option value="">Select Location</option>
              {locations.map(loc => (
                <option key={loc.id} value={loc.name}>{loc.name}</option>
              ))}
            </select>
            {errors.wholesaleLocation && <p className="mt-1 text-sm text-red-500">{errors.wholesaleLocation}</p>}
          </div> */}

          {/* Inventory and Status Section */}
          <div className="md:col-span-2 mt-4">
            <h3 className="text-sm font-semibold text-gray-900 border-b pb-2 mb-2">Inventory and Status</h3>
          </div>

          {/* Stock by Location — dynamic */}
          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-gray-700">
                {advancedStockManagement ? 'Stock by Location' : 'Total Quantity'}
              </label>
              <div className="flex items-center gap-2">

                {locationsLoading && advancedStockManagement && <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin" />}
              </div>
            </div>
            {!advancedStockManagement ? (
              <input
                type="number"
                name="quantity"
                value={formData.quantity}
                readOnly
                className={`${inputCls(errors.quantity)} bg-gray-50 text-gray-500 cursor-not-allowed`}
                placeholder="0"
              />
            ) : (
              <>
                {!locationsLoading && locations.length === 0 && (
                  <p className="text-xs text-gray-400 italic">
                    No locations found. Create locations first to manage stock per location.
                  </p>
                )}
                {locations.length > 0 && (
                  <div className={`grid gap-4 ${locations.length <= 3 ? `grid-cols-${locations.length}` : 'grid-cols-2 md:grid-cols-3'}`}>
                    {locations.map(loc => (
                      <div key={loc.id}>
                        <label className="block text-xs font-medium text-gray-600 mb-1">{loc.name}</label>
                        <input
                          type="number"
                          readOnly
                          value={stockByLocation[loc.name] ?? '0'}
                          className="w-full px-3 py-2 border border-gray-200 bg-gray-50 text-gray-500 rounded-lg focus:outline-none text-sm cursor-not-allowed"
                          placeholder="0"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Status */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select name="status" value={formData.status} onChange={handleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          {/* Hot Selling checkbox */}
          <div className="flex items-center">
            <label className="flex items-center gap-2 cursor-pointer pt-2">
              <input type="checkbox" name="hotSelling" checked={formData.hotSelling} onChange={handleChange}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-2 focus:ring-blue-500" />
              <span className="text-sm font-medium text-gray-700">Mark as Hot Selling</span>
            </label>
          </div>

          {/* Image Upload */}
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Product Image
            </label>
            <div className="flex items-center gap-4">
              {formData.imageUrl ? (
                <div className="relative group">
                  <img
                    src={getImageUrl(formData.imageUrl)}
                    alt="Product Preview"
                    className="h-24 w-24 object-contain border border-gray-200 rounded-lg p-2 bg-gray-50"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setFormData(prev => ({ ...prev, imageUrl: '' }));
                      setImageFile(null);
                    }}
                    className="absolute -top-2 -right-2 bg-red-100 text-red-600 rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm border border-red-200"
                    title="Remove image"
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

        <div className="flex gap-3 pt-6 border-t border-gray-200">
          <button type="button" onClick={onClose} disabled={isUploading}
            className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium disabled:opacity-50">
            Cancel
          </button>
          <button type="submit" disabled={isUploading}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium flex items-center justify-center gap-2 disabled:opacity-50">
            {isUploading && <Loader2 className="h-4 w-4 animate-spin" />}
            {product ? 'Update Product' : 'Add Product'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
