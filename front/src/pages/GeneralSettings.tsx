import { useState } from 'react';
import { Layout } from '../components/Layout';
import {
  Settings, Loader2,
  Tag, Hash, Package,
  BadgePercent, Truck, FileText,
  MapPin, CheckCircle2
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';

export function GeneralSettings() {
  const {
    inventorySimpleMode,
    advancedStockManagement,
    autoGenCategoryCode,
    autoGenBrandCode,
    autoGenProductCode,
    autoGenPromotionCode,
    autoGenVendorCode,
    autoGenPOCode,
    autoGenLocationCode,
    autoGenSACode,
    enableOrderStatusChange,
    updateSettings,
    isLoading
  } = useSettings();

  const [savingField, setSavingField] = useState<string | null>(null);
  const { success, error: toastError } = useToast();

  const handleToggle = async (field: string, currentVal: boolean, apiKey: string) => {
    try {
      setSavingField(field);
      await updateSettings({ [apiKey]: !currentVal });
      success('Setting updated successfully');
    } catch (err) {
      console.error(err);
      toastError('Failed to update setting');
    } finally {
      setSavingField(null);
    }
  };

  const SettingRow = ({
    icon: Icon,
    label,
    description,
    checked,
    onToggle,
    isSaving,
    details = []
  }: any) => (
    <div className="flex items-start justify-between p-5 bg-white rounded-xl border border-gray-100 hover:border-blue-200 hover:shadow-sm transition-all duration-300">
      <div className="flex gap-4">
        <div className={`p-2.5 rounded-lg transition-colors h-8 ${checked ? 'bg-blue-50 text-blue-600' : 'bg-gray-50 text-gray-400'}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-sm font-semibold text-gray-900">{label}</h3>
            {isSaving && <Loader2 className="h-3 w-3 text-blue-500 animate-spin" />}
          </div>
          <p className="text-sm text-gray-600 leading-relaxed mb-3">{description}</p>
          {details.length > 0 && checked && (
            <div className="space-y-2">
              {details.map((detail: string, i: number) => (
                <div key={i} className="flex items-center gap-2 text-[11px] text-blue-600 bg-blue-50/50 py-1 px-2 rounded-md w-fit">
                  <CheckCircle2 className="h-3 w-3" />
                  {detail}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <label className="relative inline-flex items-center cursor-pointer">
        <input
          type="checkbox"
          className="sr-only peer"
          checked={checked}
          onChange={onToggle}
          disabled={isSaving}
        />
        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-100 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
      </label>
    </div>
  );

  if (isLoading) {
    return (
      <Layout title="General Settings">
        <div className="flex flex-col items-center justify-center min-h-[400px] gap-3">
          <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
          <p className="text-sm text-gray-500 font-medium">Synchronizing settings...</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="General Settings">
      <div className="p-6">
        {/* Header Section */}
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-2">
            <Settings className="h-8 w-8 text-blue-600" />
            <h1 className="text-2xl font-semibold text-gray-900">General Settings</h1>
          </div>
          <p className="text-gray-600">Configure core business logic, automation, and workflow preferences</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Main Controls */}
          <div className="lg:col-span-12 space-y-8">

            {/* Inventory Automation Section */}
            <section>
              <div className="flex items-center gap-2 mb-4 px-1">
                <Package className="h-4 w-4 text-gray-400" />
                <h2 className="text-sm font-semibold text-gray-900">Inventory Automation</h2>
              </div>
              <div className="grid grid-cols-1 gap-4">
                <SettingRow
                  icon={Truck}
                  label="Inventory Simple Mode"
                  description="Bypass standard purchase order workflows. Ideal for small stores or fast-moving physical stock where manual intake documentation is secondary."
                  checked={inventorySimpleMode}
                  onToggle={() => handleToggle('inventorySimpleMode', inventorySimpleMode, 'inventory_simple_mode')}
                  isSaving={savingField === 'inventorySimpleMode'}
                  details={[
                    "Hides Purchase Orders module from navigation",
                    "New products auto-initialise with 1000 units in all locations",
                    "New locations auto-populate all products with 1000 units"
                  ]}
                />
                <SettingRow
                  icon={Package}
                  label="Advanced Stock Management"
                  description="Enable comprehensive stock tracking across multiple locations. If disabled, products will use a single global quantity field."
                  checked={advancedStockManagement}
                  onToggle={() => handleToggle('advancedStockManagement', advancedStockManagement, 'advanced_stock_management')}
                  isSaving={savingField === 'advancedStockManagement'}
                  details={[
                    "Enables per-location stock tracking",
                    "Supports stock movements and reservations",
                    "Integrates with detailed inventory reports"
                  ]}
                />
              </div>
            </section>

            {/* Workflow & UI Controls Section */}
            <section>
              <div className="flex items-center gap-2 mb-4 px-1">
                <Settings className="h-4 w-4 text-gray-400" />
                <h2 className="text-sm font-semibold text-gray-900">Workflow & UI Controls</h2>
              </div>
              <div className="grid grid-cols-1 gap-4">
                <SettingRow
                  icon={Settings}
                  label="Manual Order Status Changer"
                  description="Toggle the ability to advance order states directly from the Order Management screen. If disabled, the action buttons will be hidden."
                  checked={enableOrderStatusChange}
                  onToggle={() => handleToggle('enableOrderStatusChange', enableOrderStatusChange, 'enable_order_status_change')}
                  isSaving={savingField === 'enableOrderStatusChange'}
                />
              </div>
            </section>

            {/* Code Generation Section */}
            <section>
              <div className="flex items-center gap-2 mb-4 px-1">
                <Hash className="h-4 w-4 text-gray-400" />
                <h2 className="text-sm font-semibold text-gray-900">Sequential ID & Code Automation</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SettingRow
                  icon={Tag}
                  label="Auto-generate Category Slugs"
                  description="Automatically creates URL-friendly slugs from category names during creation."
                  checked={autoGenCategoryCode}
                  onToggle={() => handleToggle('autoGenCategoryCode', autoGenCategoryCode, 'auto_gen_category_code')}
                  isSaving={savingField === 'autoGenCategoryCode'}
                />
                <SettingRow
                  icon={BadgePercent}
                  label="Auto-generate Brand Slugs"
                  description="Bridges the gap between brand names and their digital identifiers automatically."
                  checked={autoGenBrandCode}
                  onToggle={() => handleToggle('autoGenBrandCode', autoGenBrandCode, 'auto_gen_brand_code')}
                  isSaving={savingField === 'autoGenBrandCode'}
                />
                <SettingRow
                  icon={Hash}
                  label="Auto-generate Product SKUs"
                  description="Generates sequential numeric SKUs if not provided manually during product creation."
                  checked={autoGenProductCode}
                  onToggle={() => handleToggle('autoGenProductCode', autoGenProductCode, 'auto_gen_product_code')}
                  isSaving={savingField === 'autoGenProductCode'}
                />
                <SettingRow
                  icon={BadgePercent}
                  label="Auto-generate Promotion Codes"
                  description="Creates unique sequential codes for new marketing promotions."
                  checked={autoGenPromotionCode}
                  onToggle={() => handleToggle('autoGenPromotionCode', autoGenPromotionCode, 'auto_gen_promotion_code')}
                  isSaving={savingField === 'autoGenPromotionCode'}
                />
                <SettingRow
                  icon={Truck}
                  label="Auto-generate Vendor Codes"
                  description="Automatically assigns VND- prefixed sequential identifiers to new suppliers."
                  checked={autoGenVendorCode}
                  onToggle={() => handleToggle('autoGenVendorCode', autoGenVendorCode, 'auto_gen_vendor_code')}
                  isSaving={savingField === 'autoGenVendorCode'}
                />
                <SettingRow
                  icon={FileText}
                  label="Auto-generate PO Numbers"
                  description="Ensures every Purchase Order has a perfect sequential PO-001 style reference."
                  checked={autoGenPOCode}
                  onToggle={() => handleToggle('autoGenPOCode', autoGenPOCode, 'auto_gen_po_code')}
                  isSaving={savingField === 'autoGenPOCode'}
                />
                <SettingRow
                  icon={MapPin}
                  label="Auto-generate Location Codes"
                  description="Automatically creates LOC- prefixed identifiers for new warehouse or store locations."
                  checked={autoGenLocationCode}
                  onToggle={() => handleToggle('autoGenLocationCode', autoGenLocationCode, 'auto_gen_location_code')}
                  isSaving={savingField === 'autoGenLocationCode'}
                />
                <SettingRow
                  icon={FileText}
                  label="Auto-generate Stock Adjustment Numbers"
                  description="Automatically assigns SA-YYYYMMDD-XXXX sequential identifiers to new stock corrections."
                  checked={autoGenSACode}
                  onToggle={() => handleToggle('autoGenSACode', autoGenSACode, 'auto_gen_sa_code')}
                  isSaving={savingField === 'autoGenSACode'}
                />
              </div>
            </section>


          </div>
        </div>
      </div>
    </Layout>
  );
}
