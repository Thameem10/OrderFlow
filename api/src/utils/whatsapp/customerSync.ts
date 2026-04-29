import { prisma } from '../../whatsapp/config.js';

/**
 * Synchronizes a customer's profile name from WhatsApp.
 * Updates the name if it is currently a default value like "WhatsApp User".
 */
export async function syncCustomerProfile(userPhone: string, profileName?: string) {
  if (!userPhone) return null;

  try {
    const customer = await prisma.customer.findFirst({
      where: { whatsappNo: userPhone },
    });

    const isDefaultName = (name: string) => {
      const n = name.toLowerCase();
      return n === 'whatsapp user' || n === 'bulk import customer' || n === 'unknown' || n === '' || !n;
    };

    if (customer) {
      if (profileName && profileName.trim() !== '' && customer.name !== profileName) {
        console.log(`Syncing name for ${userPhone}: ${customer.name} -> ${profileName}`);
        return await prisma.customer.update({
          where: { id: customer.id },
          data: { name: profileName },
        });
      }
      return customer;
    } else {
      console.log(`Creating new customer for ${userPhone} with name: ${profileName || 'WhatsApp User'}`);
      return await prisma.customer.create({
        data: {
          whatsappNo: userPhone,
          name: (profileName && profileName.trim() !== '') ? profileName : 'WhatsApp User',
          address: 'Unknown',
        },
      });
    }
  } catch (error) {
    console.error('Error in syncCustomerProfile:', error);
    return null;
  }
}
