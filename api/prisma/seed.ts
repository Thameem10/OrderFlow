import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {

  // Define modules and actions
  const modules = [
    'Dashboard',
    'Orders',
    'Customers',
    'Categories',
    'Brands',
    'Products',
    'Locations',
    'Users',
    'Roles',
    'Permissions',
    'Payments',
    'Refunds',
    'Settlements',
    'Promotions',
    'Vendors',
    'Purchase Orders',
    'Stock Adjustment',
    'Audit Logs',
    'Settings',
  ];

  const actions = ['View', 'Create', 'Update', 'Delete'];

  // All module permissions list
  const permissionsData: any[] = [];
  for (const moduleName of modules) {
    for (const action of actions) {
      const name = `${moduleName.toLowerCase().replace(/\s+/g, '_')}_${action.toLowerCase()}`;
      permissionsData.push({
        module: moduleName,
        action,
        name,
        description: `${action} ${moduleName}`,
      });
    }
  }

  // Seed permissions
  const createdPermissions = [];
  for (const p of permissionsData) {
    const perm = await prisma.permission.upsert({
      where: { name: p.name },
      update: { module: p.module, action: p.action, description: p.description },
      create: p,
    });
    createdPermissions.push(perm);
  }

  // Create Super Admin role
  const superAdminRole = await prisma.role.upsert({
    where: { name: 'Super Admin' },
    update: { description: 'Full access to all modules', isSystem: true },
    create: { name: 'Super Admin', description: 'Full access to all modules', isSystem: true },
  });

  // Assign all permissions to Super Admin role
  for (const perm of createdPermissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: superAdminRole.id,
          permissionId: perm.id,
        },
      },
      update: {},
      create: {
        roleId: superAdminRole.id,
        permissionId: perm.id,
      },
    });
  }

  const passwordHash = await bcrypt.hash('OrderFlow!@#$%', 10);
  await prisma.user.upsert({
    where: { email: 'admin@orderflow.sg' },
    update: {
      roleId: superAdminRole.id,
    },
    create: {
      email: 'admin@orderflow.sg',
      passwordHash,
      name: 'Super Admin',
      roleId: superAdminRole.id,
      status: 'ACTIVE',
    },
  });

  const existing = await prisma.companySettings.findFirst();
  if (!existing) {
    await prisma.companySettings.create({
      data: {
        companyName: 'OrderFlow Company',
        companyLogoUrl: '',
        addressLine1: '123 Business Street',
        addressLine2: '',
        city: 'Singapore',
        state: 'Singapore',
        postalCode: '018989',
        country: 'Singapore',
        gstNumber: '',
        phone: '',
        email: '',
        website: '',
        currency: 'SGD',
        timezone: 'Asia/Singapore',
        gstPercentage: 8,
        adminAlertEmail: 'admin@orderflow.sg',
        defaultDeliveryFee: 3.50,
        emailDeliveryUpdate: true,
        emailOrderConfirmation: true,
        emailRefundNotification: true,
        freeDeliveryThreshold: 80,
        lowStockAlertEnabled: true,
        lowStockThreshold: 10,
        maxDeliveryDistanceKm: 20,
        smsDeliveryUpdate: false,
        smsOrderConfirmation: false,
      },
    });
  }

  const generalSettings = await prisma.generalSetting.findFirst();
  if (!generalSettings) {
    await prisma.generalSetting.create({
      data: {
        advancedStockManagement: true,
        inventorySimpleMode: true,
        autoGenCategoryCode: true,
        autoGenBrandCode: true,
        autoGenProductCode: true,
        autoGenPromotionCode: true,
        autoGenVendorCode: true,
        autoGenPOCode: true,
        autoGenLocationCode: true,
        autoGenSACode: true,
        enableOrderStatusChange: true,
      },
    });
  }

  // Seed delivery providers
  const providers = [
    {
      name: 'lalamove',
      displayName: 'Lalamove',
      type: 'LALAMOVE',
      enabled: true,
      settings: {},
    },
    {
      name: 'grab',
      displayName: 'Grab Express',
      type: 'GRAB',
      enabled: false,
      settings: {},
    },
    {
      name: 'ninjavan',
      displayName: 'Ninja Van',
      type: 'NINJAVAN',
      enabled: false,
      settings: {},
    },

  ];

  for (const provider of providers) {
    await prisma.deliveryProvider.upsert({
      where: { name: provider.name },
      update: {
        displayName: provider.displayName,
        type: provider.type,
      },
      create: provider,
    });
  }

  console.log('Seeded delivery providers');
  console.log('Seed completed.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
