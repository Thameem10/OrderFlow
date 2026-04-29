import { Request, Response } from 'express';
import { prisma } from '../config/db.js';
import { createAuditLog } from '../utils/audit.js';

export const getCompanySettings = async (_req: Request, res: Response) => {
  try {
    const settings = await prisma.companySettings.findFirst();
    if (!settings) {
      res.status(404).json({ error: 'Company settings not found' });
      return;
    }
    res.json({
      id: String(settings.id),
      company_name: settings.companyName,
      company_logo_url: settings.companyLogoUrl,
      address_line1: settings.addressLine1,
      address_line2: settings.addressLine2,
      city: settings.city,
      state: settings.state,
      postal_code: settings.postalCode,
      country: settings.country,
      gst_number: settings.gstNumber,
      phone: settings.phone,
      email: settings.email,
      website: settings.website,
      currency: settings.currency,
      timezone: settings.timezone,

      // Delivery Settings (General)
      default_delivery_provider_id: settings.defaultDeliveryProviderId,
      max_delivery_distance_km: settings.maxDeliveryDistanceKm,
      default_delivery_fee: settings.defaultDeliveryFee,
      free_delivery_threshold: settings.freeDeliveryThreshold,

      // Notification Settings
      email_order_confirmation: settings.emailOrderConfirmation,
      email_refund_notification: settings.emailRefundNotification,
      email_delivery_update: settings.emailDeliveryUpdate,
      sms_order_confirmation: settings.smsOrderConfirmation,
      sms_delivery_update: settings.smsDeliveryUpdate,
      admin_alert_email: settings.adminAlertEmail,
      low_stock_threshold: settings.lowStockThreshold,
      low_stock_alert_enabled: settings.lowStockAlertEnabled,
      gst_percentage: (settings as any).gstPercentage,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch company settings' });
  }
};

export const updateCompanySettings = async (req: Request, res: Response) => {
  try {
    const existing = await prisma.companySettings.findFirst();
    const data = req.body;
    const mapped: any = {
      companyName: data.company_name,
      companyLogoUrl: data.company_logo_url,
      addressLine1: data.address_line1,
      addressLine2: data.address_line2,
      city: data.city,
      state: data.state,
      postalCode: data.postal_code,
      country: data.country,
      gstNumber: data.gst_number,
      phone: data.phone,
      email: data.email,
      website: data.website,
      currency: data.currency,
      timezone: data.timezone,
      gstPercentage: data.gst_percentage !== undefined ? parseFloat(data.gst_percentage) : undefined,
    };

    // Add delivery settings if present in request
    if (data.default_delivery_provider_id !== undefined) mapped.defaultDeliveryProviderId = data.default_delivery_provider_id ? parseInt(data.default_delivery_provider_id) : null;
    if (data.max_delivery_distance_km !== undefined) mapped.maxDeliveryDistanceKm = parseFloat(data.max_delivery_distance_km);
    if (data.default_delivery_fee !== undefined) mapped.defaultDeliveryFee = parseFloat(data.default_delivery_fee);
    if (data.free_delivery_threshold !== undefined) mapped.freeDeliveryThreshold = parseFloat(data.free_delivery_threshold);

    // Add notification settings if present in request
    if (data.email_order_confirmation !== undefined) mapped.emailOrderConfirmation = data.email_order_confirmation;
    if (data.email_refund_notification !== undefined) mapped.emailRefundNotification = data.email_refund_notification;
    if (data.email_delivery_update !== undefined) mapped.emailDeliveryUpdate = data.email_delivery_update;
    if (data.sms_order_confirmation !== undefined) mapped.smsOrderConfirmation = data.sms_order_confirmation;
    if (data.sms_delivery_update !== undefined) mapped.smsDeliveryUpdate = data.sms_delivery_update;
    if (data.admin_alert_email !== undefined) mapped.adminAlertEmail = data.admin_alert_email;
    if (data.low_stock_threshold !== undefined) mapped.lowStockThreshold = parseInt(data.low_stock_threshold);
    if (data.low_stock_alert_enabled !== undefined) mapped.lowStockAlertEnabled = data.low_stock_alert_enabled;

    if (!existing) {
      const created = await prisma.companySettings.create({
        data: mapped,
      });

      await createAuditLog({
        userId: req.user!.userId,
        actionType: 'UPDATE_COMPANY_SETTINGS',
        entityId: created.id,
        details: `Created company settings for ${created.companyName}`,
        ipAddress: req.ip || 'unknown',
      });

      return res.json(created);
    }
    const updated = await prisma.companySettings.update({
      where: { id: existing.id },
      data: mapped,
    });

    await createAuditLog({
      userId: req.user!.userId,
      actionType: 'UPDATE_COMPANY_SETTINGS',
      entityId: updated.id,
      details: `Updated company settings for ${updated.companyName}`,
      ipAddress: req.ip || 'unknown',
    });

    res.json(updated);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to update company settings' });
  }
};

