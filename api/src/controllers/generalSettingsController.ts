import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

export const getGeneralSettings = async (_req: Request, res: Response) => {
  try {
    let settings = await prisma.generalSetting.findFirst();
    
    if (!settings) {
      settings = await (prisma.generalSetting as any).create({
        data: {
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
          enableOrderStatusChange: true
        },
      });
    }

    res.json({
      inventory_simple_mode: (settings as any).inventorySimpleMode,
      advanced_stock_management: (settings as any).advancedStockManagement,
      auto_gen_category_code: (settings as any).autoGenCategoryCode,
      auto_gen_brand_code: (settings as any).autoGenBrandCode,
      auto_gen_product_code: (settings as any).autoGenProductCode,
      auto_gen_promotion_code: (settings as any).autoGenPromotionCode,
      auto_gen_vendor_code: (settings as any).autoGenVendorCode,
      auto_gen_po_code: (settings as any).autoGenPOCode,
      auto_gen_location_code: (settings as any).autoGenLocationCode,
      auto_gen_sa_code: (settings as any).autoGenSACode,
      enable_order_status_change: (settings as any).enableOrderStatusChange ?? true
    });
  } catch (error) {
    console.error('Error fetching general settings:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateGeneralSettings = async (req: Request, res: Response) => {
  try {
    const {
      inventory_simple_mode,
      advanced_stock_management,
      auto_gen_category_code,
      auto_gen_brand_code,
      auto_gen_product_code,
      auto_gen_promotion_code,
      auto_gen_vendor_code,
      auto_gen_po_code,
      auto_gen_location_code,
      auto_gen_sa_code,
      enable_order_status_change
    } = req.body;

    const settings = await prisma.generalSetting.findFirst();

    if (!settings) {
      return res.status(404).json({ error: 'General settings not found' });
    }

    const updated = await (prisma.generalSetting as any).update({
      where: { id: settings.id },
      data: {
        inventorySimpleMode: inventory_simple_mode !== undefined ? inventory_simple_mode : settings.inventorySimpleMode,
        advancedStockManagement: advanced_stock_management !== undefined ? advanced_stock_management : settings.advancedStockManagement,
        autoGenCategoryCode: auto_gen_category_code !== undefined ? auto_gen_category_code : settings.autoGenCategoryCode,
        autoGenBrandCode: auto_gen_brand_code !== undefined ? auto_gen_brand_code : settings.autoGenBrandCode,
        autoGenProductCode: auto_gen_product_code !== undefined ? auto_gen_product_code : settings.autoGenProductCode,
        autoGenPromotionCode: auto_gen_promotion_code !== undefined ? auto_gen_promotion_code : settings.autoGenPromotionCode,
        autoGenVendorCode: auto_gen_vendor_code !== undefined ? auto_gen_vendor_code : settings.autoGenVendorCode,
        autoGenPOCode: auto_gen_po_code !== undefined ? auto_gen_po_code : settings.autoGenPOCode,
        autoGenLocationCode: auto_gen_location_code !== undefined ? auto_gen_location_code : settings.autoGenLocationCode,
        autoGenSACode: auto_gen_sa_code !== undefined ? auto_gen_sa_code : (settings as any).autoGenSACode,
        enableOrderStatusChange: enable_order_status_change !== undefined ? enable_order_status_change : (settings as any).enableOrderStatusChange
      },
    });

    // Log the change
    await createAuditLog({
      userId: (req as any).user.userId,
      actionType: 'UPDATE_GENERAL_SETTINGS',
      entityId: updated.id,
      details: `Updated general settings. Old: ${JSON.stringify(settings)}, New: ${JSON.stringify(updated)}`,
      ipAddress: req.ip || 'unknown'
    });

    res.json({
      inventory_simple_mode: updated.inventorySimpleMode,
      advanced_stock_management: updated.advancedStockManagement,
      auto_gen_category_code: updated.autoGenCategoryCode,
      auto_gen_brand_code: updated.autoGenBrandCode,
      auto_gen_product_code: updated.autoGenProductCode,
      auto_gen_promotion_code: updated.autoGenPromotionCode,
      auto_gen_vendor_code: updated.autoGenVendorCode,
      auto_gen_po_code: updated.autoGenPOCode,
      auto_gen_location_code: updated.autoGenLocationCode,
      auto_gen_sa_code: (updated as any).autoGenSACode,
      enable_order_status_change: (updated as any).enableOrderStatusChange
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update general settings' });
  }
};

