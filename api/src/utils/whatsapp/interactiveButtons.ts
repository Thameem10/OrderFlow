export interface WhatsAppButton {
  id: string;
  title: string;
}

export interface WhatsAppSection {
  title: string;
  rows: WhatsAppRow[];
}

export interface WhatsAppRow {
  id: string;
  title: string;
  description?: string;
}

export function createProductQuantityButtons(productId: number | string, quantities = [1, 2, 5]): WhatsAppButton[] {
  return quantities.slice(0, 3).map(qty => ({
    id: `add_${productId}_${qty}`,
    title: `Add ${qty}`,
  }));
}

export function createCartActionButtons(): WhatsAppButton[] {
  return [
    {
      id: 'view_cart',
      title: '🛒 View Cart',
    },
    {
      id: 'continue_shopping',
      title: '🛍️ Keep Shopping',
    },
    {
      id: 'checkout',
      title: '✅ Checkout',
    },
  ];
}

export function createCartManagementButtons(): WhatsAppButton[] {
  return [
    {
      id: 'continue_shopping',
      title: '➕ Add More',
    },
    {
      id: 'clear_cart',
      title: '🗑️ Clear Cart',
    },
    {
      id: 'checkout',
      title: '✅ Checkout',
    },
  ];
}

export function createProductListSections(products: any[]): WhatsAppSection[] {
  const categoryMap: Record<string, WhatsAppRow[]> = {};

  products.forEach(product => {
    const categoryName = product.category?.name || 'General';
    if (!categoryMap[categoryName]) {
      categoryMap[categoryName] = [];
    }

    // Main project handles stock in ProductStock relation
    // We'll calculate total stock or check a specific location later
    const totalStock = product.productStocks?.reduce((acc: number, curr: any) => acc + curr.quantity, 0) ?? 0;
    const stockText = totalStock > 0 ? 'In Stock ✅' : 'Out of Stock ❌';
    const priceText = `$${parseFloat(product.basePrice).toFixed(2)}`;

    categoryMap[categoryName].push({
      id: `product_${product.id}`,
      title: `${product.name}`,
      description: `${priceText} - ${stockText}`,
    });
  });

  const sections = Object.entries(categoryMap).map(([category, rows]) => ({
    title: category,
    rows: rows.slice(0, 10),
  }));

  return sections.slice(0, 10);
}

export function createWelcomeButtons(): WhatsAppButton[] {
  return [
    {
      id: 'browse_products',
      title: '🛍️ Browse Products',
    },
    {
      id: 'view_cart',
      title: '🛒 View Cart',
    },
    {
      id: 'help',
      title: '❓ Help',
    },
  ];
}

export function formatCartMessage(cartData: any): string {
  if (!cartData.cartItems || cartData.cartItems.length === 0) {
    return '🛒 Your cart is empty.\n\nStart shopping by browsing our products!';
  }

  let message = '🛒 *Your Shopping Cart*\n\n';

  cartData.cartItems.forEach((item: any, index: number) => {
    const product = item.product;
    const itemTotal = (item.priceAtAddition * item.quantity).toFixed(2);
    message += `${index + 1}. ${product.name} x${item.quantity} - $${itemTotal}\n`;
  });

  const total = cartData.cartItems.reduce((acc: number, item: any) => acc + (item.priceAtAddition * item.quantity), 0);
  message += `\n━━━━━━━━━━━━━━━\n`;
  message += `💰 *Total: $${total.toFixed(2)}*`;

  return message;
}

export function formatProductDetails(product: any, stockInLocation: number): string {
  const stockStatus = stockInLocation > 0
    ? `Stock: ${stockInLocation} available ✅`
    : 'Out of Stock ❌';

  let message = `*${product.name}*\n\n`;
  message += `💰 Price: $${parseFloat(product.basePrice).toFixed(2)}\n`;
  message += `${stockStatus}\n`;

  if (product.description) {
    message += `\n${product.description}\n`;
  }

  return message;
}

export function formatOrderConfirmation(orderData: any): string {
  let message = '✅ *Order Confirmed!*\n\n';
  message += `Order ID: ${orderData.id}\n`;
  message += `Total: $${parseFloat(orderData.grandTotal).toFixed(2)}\n`;
  message += `Status: ${orderData.state}\n\n`;
  message += `━━━━━━━━━━━━━━━\n\n`;
  message += `Thank you for your order! We'll process it shortly.`;

  return message;
}

export function getHelpMessage(): string {
  let message = '📖 *Available Commands*\n\n';
  message += '🛍️ Shopping:\n';
  message += '• "products" or "catalog" - Browse products\n';
  message += '• "balloon, 2 quantity" - Add items\n';
  message += '• Send voice note to add items\n\n';
  message += '🛒 Cart:\n';
  message += '• "cart" or "view cart" - View cart\n';
  message += '• "remove balloon" - Remove item\n';
  message += '• "clear cart" - Empty cart\n\n';
  message += '✅ Checkout:\n';
  message += '• "checkout" - Place order\n\n';
  message += '❓ Help:\n';
  message += '• "help" - Show this message';

  return message;
}
