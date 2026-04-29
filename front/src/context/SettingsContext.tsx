import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { api } from '../services/api';
import { useAuth } from './AuthContext';

interface SettingsContextType {
  inventorySimpleMode: boolean;
  advancedStockManagement: boolean;
  autoGenCategoryCode: boolean;
  autoGenBrandCode: boolean;
  autoGenProductCode: boolean;
  autoGenPromotionCode: boolean;
  autoGenVendorCode: boolean;
  autoGenPOCode: boolean;
  autoGenLocationCode: boolean;
  autoGenSACode: boolean;
  enableOrderStatusChange: boolean;
  companyLogo: string | null;
  isLoading: boolean;
  refreshSettings: () => Promise<void>;
  updateSettings: (settings: Partial<{
    inventory_simple_mode: boolean;
    advanced_stock_management: boolean;
    auto_gen_category_code: boolean;
    auto_gen_brand_code: boolean;
    auto_gen_product_code: boolean;
    auto_gen_promotion_code: boolean;
    auto_gen_vendor_code: boolean;
    auto_gen_po_code: boolean;
    auto_gen_location_code: boolean;
    auto_gen_sa_code: boolean;
    enable_order_status_change: boolean;
  }>) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextType | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [settings, setSettings] = useState({
    inventorySimpleMode: false,
    advancedStockManagement: false,
    autoGenCategoryCode: false,
    autoGenBrandCode: false,
    autoGenProductCode: false,
    autoGenPromotionCode: false,
    autoGenVendorCode: false,
    autoGenPOCode: false,
    autoGenLocationCode: false,
    autoGenSACode: false,
    enableOrderStatusChange: true,
    companyLogo: null
  });
  const [isLoading, setIsLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    setIsLoading(true);
    try {
      const [generalData, companyData] = await Promise.all([
        api.generalSettings.get(),
        api.companySettings.get() as any
      ]);
      setSettings({
        inventorySimpleMode: generalData.inventory_simple_mode,
        advancedStockManagement: generalData.advanced_stock_management,
        autoGenCategoryCode: generalData.auto_gen_category_code,
        autoGenBrandCode: generalData.auto_gen_brand_code,
        autoGenProductCode: generalData.auto_gen_product_code,
        autoGenPromotionCode: generalData.auto_gen_promotion_code,
        autoGenVendorCode: generalData.auto_gen_vendor_code,
        autoGenPOCode: generalData.auto_gen_po_code,
        autoGenLocationCode: generalData.auto_gen_location_code,
        autoGenSACode: generalData.auto_gen_sa_code,
        enableOrderStatusChange: generalData.enable_order_status_change,
        companyLogo: companyData?.company_logo_url || null
      });
    } catch (err) {
      console.error('Failed to fetch settings', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      refreshSettings();
    } else {
      setSettings({
        inventorySimpleMode: false,
        advancedStockManagement: false,
        autoGenCategoryCode: false,
        autoGenBrandCode: false,
        autoGenProductCode: false,
        autoGenPromotionCode: false,
        autoGenVendorCode: false,
        autoGenPOCode: false,
        autoGenLocationCode: false,
        autoGenSACode: false,
        enableOrderStatusChange: true,
        companyLogo: null
      });
      setIsLoading(false);
    }
  }, [refreshSettings, isAuthenticated]);

  const updateSettings = async (newSettings: Partial<any>) => {
    try {
      const data = await api.generalSettings.update(newSettings);
      // Data returned from API is now snake_case, map it to camelCase for state
      setSettings({
        inventorySimpleMode: data.inventory_simple_mode,
        advancedStockManagement: data.advanced_stock_management,
        autoGenCategoryCode: data.auto_gen_category_code,
        autoGenBrandCode: data.auto_gen_brand_code,
        autoGenProductCode: data.auto_gen_product_code,
        autoGenPromotionCode: data.auto_gen_promotion_code,
        autoGenVendorCode: data.auto_gen_vendor_code,
        autoGenPOCode: data.auto_gen_po_code,
        autoGenLocationCode: data.auto_gen_location_code,
        autoGenSACode: data.auto_gen_sa_code,
        enableOrderStatusChange: data.enable_order_status_change,
        companyLogo: settings.companyLogo // Keep existing companyLogo
      });
    } catch (err) {
      console.error('Failed to update settings', err);
      throw err;
    }
  };

  return (
    <SettingsContext.Provider
      value={{
        ...settings,
        isLoading,
        refreshSettings,
        updateSettings,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
