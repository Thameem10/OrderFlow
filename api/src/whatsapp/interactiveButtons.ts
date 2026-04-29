export function createProductQuantityButtons(productId: any, quantities = [1, 2, 5]) {
    return quantities.slice(0, 3).map(qty => ({
        id: `add_${productId}_${qty}`,
        title: `Add ${qty}`,
    }));
}

export function createCartActionButtons() {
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

export function createCartManagementButtons() {
    return [
        {
            id: 'continue_shopping',
            title: '➕ Add More',
        },
        {
            id: 'manage_items',
            title: '📝 Manage Items',
        },
        {
            id: 'checkout',
            title: '✅ Checkout',
        },
    ];
}

export function createCartItemManagementButtons(productId: number) {
    return [
        {
            id: `edit_qty_${productId}`,
            title: '✏️ Edit Qty',
        },
        {
            id: `remove_item_${productId}`,
            title: '🗑️ Remove',
        },
        {
            id: 'view_cart',
            title: '🔙 Back',
        },
    ];
}

export function createProductListSections(products: any, includeBack: boolean = false, offset: number = 0, categoryName?: string) {
    const categoryMap: Record<string, any[]> = {};

    let maxRows = 10;
    if (includeBack) maxRows--; // Reserve for "Back"

    const willHaveNext = products.length > offset + maxRows;
    if (willHaveNext) maxRows--; // Reserve for "Next Page"

    const currentProducts = products.slice(offset, offset + maxRows);
    const hasMore = products.length > offset + maxRows;

    currentProducts.forEach((product: any) => {
        // Handle both object and potentially flat category field
        let category = 'General';
        if (product.category) {
            category = typeof product.category === 'object' ? (product.category.name || 'General') : String(product.category);
        }

        const priceText = product.promoPrice != null
            ? `$${parseFloat(product.promoPrice || 0).toFixed(2)} (was $${parseFloat(product.basePrice || 0).toFixed(2)})`
            : `$${parseFloat(product.basePrice || 0).toFixed(2)}`;

        categoryMap[category] = categoryMap[category] || [];
        categoryMap[category].push({
            id: `product_${product.id}`,
            title: `${product.name}`,
            description: `${priceText}`,
        });
    });

    const finalSections = Object.entries(categoryMap).map(([category, rows]) => ({
        title: category,
        rows: rows,
    }));

    if (hasMore) {
        const nextOffset = offset + maxRows;
        const nextId = categoryName ? `catpage_${categoryName}_${nextOffset}` : `prodpage_${nextOffset}`;
        finalSections.push({
            title: 'More Options',
            rows: [{
                id: nextId,
                title: 'Next Page',
                description: ''
            }]
        });
    }

    if (includeBack) {
        finalSections.push({
            title: 'Navigation',
            rows: [{
                id: 'back_to_categories',
                title: 'Return to categories',
                description: ''
            }]
        });
    }

    return finalSections;
}

export function createCategoryListSections(categories: string[]) {
    const rows = categories.slice(0, 10).map(cat => ({
        id: `category_${cat}`,
        title: cat,
        description: `Browse items in ${cat}`,
    }));

    return [
        {
            title: 'Select Category',
            rows: rows,
        }
    ];
}

export function createWelcomeButtons(isAdvanced: boolean = true) {
    const buttons = [
        {
            id: 'browse_products',
            title: '🛍️ Shop Now',
        },
        {
            id: 'view_cart',
            title: '🛒 View Cart',
        },
    ];

    if (isAdvanced) {
        buttons.push({
            id: 'change_location',
            title: '📍 Change Location',
        });
    }

    buttons.push({
        id: 'help',
        title: '❓ Help',
    });

    return buttons;
}

export function formatCartMessage(cartData: any) {
    if (!cartData.items || cartData.items.length === 0) {
        return '🛒 Your cart is empty.\n\nStart shopping by browsing our products!';
    }

    let message = '🛒 *Your Shopping Cart*\n\n';

    cartData.items.forEach((item: any, index: any) => {
        const product = item.product;
        const itemTotal = (item.price * item.quantity).toFixed(2);
        if (item.promoApplied && item.promoLabel) {
            const origTotal = (item.originalPrice * item.quantity).toFixed(2);
            message += `${index + 1}. ${product.name} x${item.quantity} - $${itemTotal} ~~$${origTotal}~~ 🏷️ ${item.promoLabel}\n`;
        } else {
            message += `${index + 1}. ${product.name} x${item.quantity} - $${itemTotal}\n`;
        }
    });

    message += `\n━━━━━━━━━━━━━━━\n`;

    // Delivery type section
    const effectiveDeliveryFee = cartData.effectiveDeliveryFee ?? cartData.deliveryFee ?? 0;
    const isDelivery = cartData.deliveryType === 'DELIVERY';
    const isPickup = cartData.deliveryType === 'PICK_UP';

    if (isDelivery || isPickup) {
        message += `📦 Subtotal: $${cartData.subtotal.toFixed(2)}\n`;
    }

    // Item-level savings
    if ((cartData.itemsDiscount ?? 0) > 0) {
        message += `🏷️ Product Savings: -$${(cartData.itemsDiscount).toFixed(2)}\n`;
    }

    // Order-level discount
    if ((cartData.orderDiscount ?? 0) > 0) {
        const promoName = cartData.orderPromo?.promotionName ?? 'Promotion';
        message += `🎁 ${promoName}: -$${(cartData.orderDiscount).toFixed(2)}\n`;
    }

    // Free delivery banner
    const orderPromoType = cartData.orderPromo?.promoType;
    if (orderPromoType === 'FREE_DELIVERY' && isDelivery) {
        message += `🚚 Delivery: FREE 🎉\n`;
    } else if (isDelivery) {
        message += `🚚 Delivery Fee: $${effectiveDeliveryFee.toFixed(2)}\n`;
    } else if (isPickup) {
        message += `🛒 Pick Up: No Delivery Fee\n`;
        if (cartData.pickupSlot) {
            message += `⏰ Pickup Slot: ${cartData.pickupSlot.slot}\n`;
        }
    }

    message += `💰 *Total: $${cartData.total.toFixed(2)}*`;

    return message;
}

export function formatProductDetails(product: any) {
    let message = `*${product.name}*\n\n`;
    if (product.promoPrice != null) {
        message += `💰 Price: $${parseFloat(product.promoPrice).toFixed(2)} ~~$${parseFloat(product.basePrice).toFixed(2)}~~\n`;
        if (product.promoLabel) {
            message += `🏷️ ${product.promoLabel}\n`;
        }
    } else {
        message += `💰 Price: $${parseFloat(product.basePrice).toFixed(2)}\n`;
    }
    message += `Stock: Available ✅\n`;

    if (product.description) {
        message += `\n${product.description}\n`;
    }

    return message;
}

export function formatOrderConfirmation(orderData: any) {
    let message = '✅ *Order Confirmed!*\n\n';
    message += `Order ID: #${orderData.id}\n`;
    message += `Type: ${orderData.deliveryType === 'DELIVERY' ? '🚚 Delivery' : '🛒 Pick Up'}\n`;
    if ((orderData.discountAmount ?? 0) > 0) {
        message += `🏷️ Discount Applied: -$${parseFloat(orderData.discountAmount).toFixed(2)}\n`;
    }
    if (orderData.deliveryType === 'DELIVERY' && orderData.deliveryFee > 0) {
        message += `Delivery Fee: $${parseFloat(orderData.deliveryFee).toFixed(2)}\n`;
    } else if (orderData.deliveryType === 'DELIVERY' && orderData.deliveryFee === 0) {
        message += `Delivery Fee: FREE 🎉\n`;
    }
    message += `Total: $${parseFloat(orderData.grandTotal).toFixed(2)}\n`;
    message += `Status: ${orderData.state.replace(/_/g, ' ')}\n\n`;
    message += `━━━━━━━━━━━━━━━\n\n`;
    message += `Thank you for your order! We'll process it shortly.`;

    return message;
}

export function formatOrderStatus(order: any) {
    let message = `📦 *Order Details: #${order.id}*\n\n`;
    message += `Date: ${new Date(order.createdAt).toLocaleDateString()}\n`;
    message += `Status: ${order.state.replace(/_/g, ' ')}\n`;
    message += `Type: ${order.deliveryType === 'DELIVERY' ? '🚚 Delivery' : '🛒 Pick Up'}\n`;
    if (order.deliveryType === 'DELIVERY' && order.deliveryFee > 0) {
        message += `Delivery Fee: $${parseFloat(order.deliveryFee).toFixed(2)}\n`;
    }
    message += `Total: $${parseFloat(order.grandTotal).toFixed(2)}\n\n`;

    message += `🛒 *Items:*\n\n`;
    order.items.forEach((item: any) => {
        message += `• ${item.productName} x${item.quantity}\n`;
    });

    if (order.deliveryType === 'DELIVERY') {
        message += `\n📍 *Delivery Address:*\n\n${order.deliveryAddress || 'N/A'}`;
        if (order.deliveryPincode) message += `\nPincode: ${order.deliveryPincode}`;
    } else {
        message += `\n🛒 *Pick Up Order*`;
    }

    return message;
}

export function createOrderUpdateButtons(orderId: number) {
    return [
        { id: `view_order_${orderId}`, title: '👁️ View Order' },
        { id: 'help', title: '❓ Need Help' }
    ];
}

export function getHelpMessage() {
    let helpText = '📖 *Available Commands*\n\n';
    helpText += '• *products* - Browse our catalog\n';
    helpText += '• *cart* - View your shopping cart\n';
    helpText += '• *location* - Change your delivery area\n';
    helpText += '• *checkout* - Place your order\n';
    helpText += '• *view order* - See your latest order status\n';
    helpText += '• *clear cart* - Empty your cart\n';
    helpText += '• *clear chat* - Full reset (clears session)\n';
    helpText += '• *help* - Show this message\n\n';
    helpText += 'You can also just type what you want (e.g., "add 2 coco cola") or send a voice note!';

    return helpText;
}

export function createCartItemListSections(cartItems: any[]) {
    const rows = cartItems.map((item: any) => ({
        id: `manage_cart_item_${item.product.id}`,
        title: item.product.name,
        description: `Qty: ${item.quantity} | Total: $${(item.price * item.quantity).toFixed(2)}`,
    }));

    return [
        {
            title: 'Select Item to Manage',
            rows: rows.slice(0, 10), // Safe global limit as it's only 1 section
        }
    ];
}

export function createPendingQuantityListSections(cartItems: any[]) {
    const rows = cartItems.map((item: any) => ({
        id: `select_pending_${item.product.id}`,
        title: item.product.name,
        description: `Current Qty: ${item.quantity}`,
    }));

    return [
        {
            title: 'Which product would you like to update?',
            rows: rows.slice(0, 10),
        }
    ];
}

export function createCheckoutTypeButtons() {
    return [
        { id: 'checkout_delivery', title: '🚚 Delivery' },
        { id: 'checkout_pickup', title: '🛒 Pick Up' }
    ];
}

export function createConfirmOrderButtons() {
    return [
        { id: 'confirm_order', title: '✅ Confirm Order' },
        { id: 'change_delivery_type', title: '🔄 Change Type' }
    ];
}

export function createPickupSlotListSections(slots: any[]) {
    const rows = slots.map(slot => ({
        id: `select_slot_${slot.id}`,
        title: slot.slot,
        description: 'Available for pick up',
    }));

    return [
        {
            title: 'Select Pickup Slot',
            rows: rows.slice(0, 10),
        }
    ];
}

export function createUnitSelectionButtons() {
    return [
        { id: 'unit_number', title: '🏨 Unit Number' },
        { id: 'no_unit_number', title: '❌ No Unit Number' }
    ];
}
