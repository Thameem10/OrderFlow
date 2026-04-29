import { addToCart, getCart, clearCart, removeFromCart, updateCartItemQuantity, updateCartDeliveryOptions } from './cartManager.js';
import { getProductById, getAllProducts, getLocationsByPincode, getAllCategories, getGeneralSettings } from './productCatalog.js';
import { incrementPromotionUsage } from '../utils/promotionEngine.js';
import {
    sendInteractiveButtons,
    sendInteractiveList,
    sendMessage,
    sendImage,
    uploadMedia,
} from './whatsappClient.js';
import { generatePaymentQRForOrder } from './PaymentQRGeneration.js';
import { paymentPollingService } from './paymentPollingService.js';
import {
    createProductQuantityButtons,
    createCartActionButtons,
    createCartManagementButtons,
    createCartItemManagementButtons,
    createCartItemListSections,
    createProductListSections,
    createCategoryListSections,
    formatCartMessage,
    formatProductDetails,
    formatOrderConfirmation,
    formatOrderStatus,
    createOrderUpdateButtons,
    getHelpMessage,
    createWelcomeButtons,
    createCheckoutTypeButtons,
    createConfirmOrderButtons,
} from './interactiveButtons.js';
import { prisma, config } from './config.js';
import { session } from './session.js';
import { syncCustomerProfile } from '../utils/whatsapp/customerSync.js';
import { env } from '../config/env.js';


export async function handleButtonClick(buttonId: any, userPhone: any, profileName?: string) {
    try {
        if (buttonId.startsWith('add_')) {
            return await handleAddToCartButton(buttonId, userPhone);
        }

        if (buttonId.startsWith('remove_item_')) {
            const productId = buttonId.replace('remove_item_', '');
            return await handleRemoveCartItem(productId, userPhone);
        }

        if (buttonId.startsWith('edit_qty_')) {
            const productId = buttonId.replace('edit_qty_', '');
            return await handleEditCartItemQty(productId, userPhone);
        }

        if (buttonId.startsWith('view_order_')) {
            const orderId = buttonId.replace('view_order_', '');
            return await handleViewOrder(orderId, userPhone);
        }

        switch (buttonId) {
            case 'view_cart':
                return await handleViewCart(userPhone);

            case 'continue_shopping':
            case 'browse_products':
                return await handleBrowseProducts(userPhone);

            case 'checkout':
                return await handleCheckout(userPhone, profileName);

            case 'checkout_pickup':
            case 'checkout_delivery':
            case 'change_delivery_type':
            case 'confirm_order':
                return await handleCheckoutFlow(buttonId, userPhone, profileName);

            case 'clear_cart':
                return await handleClearCart(userPhone);

            case 'manage_items':
                return await handleManageItems(userPhone);

            case 'help':
                return await handleHelp(userPhone);

            case 'change_location':
                return await handleChangeLocation(userPhone);

            case 'back_to_categories':
                return await handleBrowseProducts(userPhone);

            case 'unit_number':
                session.setUserIntent(userPhone, 'AWAITING_UNIT_NUMBER');
                return await sendMessage(userPhone, '🏢 Please type your **Unit Number** (e.g., #12-34).');

            case 'no_unit_number':
                session.clearUserIntent(userPhone);
                const cartData = await getCart(userPhone);
                const message = formatCartMessage(cartData) + '\n\nPlease review your Delivery order below:';
                const buttons = createConfirmOrderButtons();
                return await sendInteractiveButtons(userPhone, message, buttons);

            default:
                await sendMessage(userPhone, "Sorry, I didn't understand that action. Type 'help' for available commands.");
                return;
        }
    } catch (error: any) {
        console.error('Error handling button click:', error.message);
        await sendMessage(userPhone, config.errorMessage);
    }
}

export async function handleListSelection(listItemId: any, userPhone: any, profileName?: string) {
    try {
        if (listItemId.startsWith('manage_cart_item_')) {
            const productId = listItemId.replace('manage_cart_item_', '');
            return await handleCartItemSelection(productId, userPhone);
        }

        if (listItemId.startsWith('category_')) {
            const categoryName = listItemId.replace('category_', '');
            return await handleCategorySelection(categoryName, userPhone);
        }

        if (listItemId.startsWith('product_')) {
            const productId = listItemId.replace('product_', '');
            return await handleProductSelection(productId, userPhone);
        }

        if (listItemId.startsWith('select_pending_')) {
            const productId = listItemId.replace('select_pending_', '');
            return await handlePendingQuantitySelection(productId, userPhone);
        }

        if (listItemId.startsWith('catpage_')) {
            const parts = listItemId.split('_');
            const categoryName = parts[1];
            const offset = parseInt(parts[2], 10);
            return await handleCategorySelection(categoryName, userPhone, offset);
        }

        if (listItemId.startsWith('prodpage_')) {
            const offset = parseInt(listItemId.replace('prodpage_', ''), 10);
            return await handleBrowseProducts(userPhone, offset);
        }

        if (listItemId === 'back_to_categories') {
            return await handleBrowseProducts(userPhone);
        }

        if (listItemId.startsWith('select_slot_')) {
            const slotId = listItemId.replace('select_slot_', '');
            return await handlePickupSlotSelection(slotId, userPhone, profileName);
        }

        await sendMessage(userPhone, "Sorry, I didn't understand that selection.");
    } catch (error: any) {
        console.error('Error handling list selection:', error.message);
        await sendMessage(userPhone, config.errorMessage);
    }
}

async function handleAddToCartButton(buttonId: any, userPhone: any) {
    const parts = buttonId.split('_');
    if (parts.length !== 3) {
        await sendMessage(userPhone, 'Invalid button format.');
        return;
    }

    const productId = parts[1];
    const quantity = parseInt(parts[2], 10);

    const settings = await getGeneralSettings();
    const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

    // Check if user has a location set (only if advanced stock is on)
    if (isAdvanced) {
        const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
        if (!customer || !customer.preferredLocationId) {
            await sendMessage(userPhone, "👋 Please provide your **6 digit code or location name** to check if we service your area before adding items to your cart.");
            return;
        }
    }

    const result = await addToCart(userPhone, productId, quantity);
    const totalQuantity = result.quantity || quantity;

    if (result.success && result.product) {
        const product = result.product as any;
        const price = Number(product.basePrice || product.priceAtAddition || 0);
        const subtotal = (price * totalQuantity).toFixed(2);
        const message = `✅ Added to cart!\n\n${product.name} x${totalQuantity} - $${subtotal}`;
        const buttons = createCartActionButtons();
        await sendInteractiveButtons(userPhone, message, buttons);
    } else {
        await sendMessage(userPhone, `❌ ${result.message}`);
    }
}

export async function handleViewCart(userPhone: any) {
    const cartData = await getCart(userPhone);
    const message = formatCartMessage(cartData);

    if (cartData.items.length > 0) {
        const buttons = createCartManagementButtons();
        await sendInteractiveButtons(userPhone, message, buttons);
    } else {
        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;
        const buttons = createWelcomeButtons(isAdvanced);
        await sendInteractiveButtons(userPhone, message, buttons);
    }
}

export async function handleBrowseProducts(userPhone: any, offset: number = 0) {
    const settings = await getGeneralSettings();
    const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

    const customer = await prisma.customer.findFirst({
        where: { whatsappNo: userPhone }
    });

    if (isAdvanced && (!customer || !customer.preferredLocationId)) {
        await sendMessage(userPhone, "👋 Please provide your **6 digit code or location name** to check if we service your area before browsing products.");
        return;
    }

    let locationIds: number[] = [];

    if (customer?.preferredLocationId) {
        locationIds = [customer.preferredLocationId];

        // If the address contains a pincode, we might want to include all locations for that pincode
        // but for now, let's prioritize the specific selected location to be accurate.
        // If the user wants to see all, they can just use the pincode.
        const pincodeMatch = customer.address && customer.address.match(/Pincode:?\s*(\d{6})/i);
        if (pincodeMatch) {
            const locations = await getLocationsByPincode(pincodeMatch[1]);
            const allPincodeLocationIds = locations.map(l => l.id);
            // If the preferred location is part of this pincode, use all locations for this pincode
            if (allPincodeLocationIds.includes(customer.preferredLocationId)) {
                locationIds = allPincodeLocationIds;
            }
        }
    }

    const products = await getAllProducts(isAdvanced && locationIds.length > 0 ? locationIds : undefined);

    if (products.length === 0) {
        await sendMessage(userPhone, 'No products available for your location at the moment. Please check back later.');
        return;
    }

    // IDEA to overcome 10-row limit: If many products, show CATEGORIES first
    if (products.length > 10) {
        const categories = await getAllCategories();
        if (categories.length > 1) {
            const sections = createCategoryListSections(categories);
            await sendInteractiveList(
                userPhone,
                '🛍️ Product Catalog',
                'Select a category to browse products',
                'View Categories',
                sections
            );
            return;
        }
    }

    const sections = createProductListSections(products, false, offset);

    await sendInteractiveList(
        userPhone,
        '🛍️ Product Catalog',
        'Browse our products and add to cart',
        'View Products',
        sections
    );
}

export async function handleCategorySelection(categoryName: string, userPhone: any, offset: number = 0) {
    const products = await getAllProducts(); // We could filter by location here too if needed
    const categoryProducts = products.filter(p => {
        const cat = typeof p.category === 'object' ? (p.category.name || 'General') : String(p.category);
        return cat === categoryName;
    });

    if (categoryProducts.length === 0) {
        await sendMessage(userPhone, `No products found in category "${categoryName}".`);
        return;
    }

    // Include the back button in the product list sections to make it a single message
    const sections = createProductListSections(categoryProducts, true, offset, categoryName);

    await sendInteractiveList(
        userPhone,
        `🛍️ ${categoryName}`,
        `Browsing items in ${categoryName}`,
        'Select Product',
        sections
    );
}

async function handleProductSelection(productId: any, userPhone: any) {
    const settings = await getGeneralSettings();
    const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

    // Check if user has a location set (only if advanced stock is on)
    if (isAdvanced) {
        const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
        if (!customer || !customer.preferredLocationId) {
            await sendMessage(userPhone, "👋 Please provide your **6 digit code or location name** to check if we service your area before viewing product details.");
            return;
        }
    }

    const product = await getProductById(productId);

    if (!product) {
        await sendMessage(userPhone, 'Product not found.');
        return;
    }

    // Automatically add 1 to cart as requested
    const result = await addToCart(userPhone, productId, 1);

    if (result.success && result.product) {
        const p = result.product as any;
        const totalQty = result.quantity || 1;
        const price = Number(p.basePrice || p.priceAtAddition || 0);
        const subtotal = (price * totalQty).toFixed(2);
        const message = `✅ Added to cart!\n\n*${p.name}* x${totalQty} - $${subtotal}`;
        const buttons = createCartActionButtons();
        await sendInteractiveButtons(userPhone, message, buttons);
    } else {
        await sendMessage(userPhone, `❌ ${result.message || 'Could not add to cart'}`);
    }

    session.setLastViewedProduct(userPhone, Number(productId));
}

async function handleCheckout(userPhone: any, profileName?: string) {
    const cartData = await getCart(userPhone);

    if (!cartData.items || cartData.items.length === 0) {
        await sendMessage(userPhone, '❌ Your cart is empty. Add items before checking out.');
        return;
    }

    const buttons = createCheckoutTypeButtons();
    await sendInteractiveButtons(userPhone, "How would you like to receive your order?", buttons);
}

async function handleCheckoutFlow(buttonId: string, userPhone: any, profileName?: string) {
    if (buttonId === 'change_delivery_type') {
        return await handleCheckout(userPhone, profileName);
    }

    if (buttonId === 'checkout_pickup') {
        const slots = await prisma.pickupSlot.findMany({
            where: { isActive: true },
            orderBy: { createdAt: 'asc' }
        });

        if (slots.length === 0) {
            await updateCartDeliveryOptions(userPhone, 'PICK_UP', null, 0);
            const cartData = await getCart(userPhone);
            const message = formatCartMessage(cartData) + '\n\nPlease review your Pick Up order below:';
            const buttons = createConfirmOrderButtons();
            return await sendInteractiveButtons(userPhone, message, buttons);
        }

        const { createPickupSlotListSections } = await import('./interactiveButtons.js');
        const sections = createPickupSlotListSections(slots);
        return await sendInteractiveList(
            userPhone,
            '⏰ Select Pickup Slot',
            'Please select a convenient time slot for your pickup:',
            'Select Slot',
            sections
        );
    }

    if (buttonId === 'checkout_delivery') {
        session.setUserIntent(userPhone, 'AWAITING_DELIVERY_PINCODE');
        return await sendMessage(userPhone, "🚚 *Delivery Details*\n\nPlease reply with your **6-digit Pincode** so we can calculate the delivery charges.");
    }

    if (buttonId === 'confirm_order') {
        return await handleConfirmOrder(userPhone, profileName);
    }
}

async function handleConfirmOrder(userPhone: any, profileName?: string) {
    const cartData = await getCart(userPhone);

    if (!cartData.items || cartData.items.length === 0) {
        await sendMessage(userPhone, '❌ Your cart is empty. Add items before checking out.');
        return;
    }

    const settings = await getGeneralSettings();
    const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

    // 1. Get customer and sync profile name
    const customer = await syncCustomerProfile(userPhone, profileName);

    if (!customer) {
        await sendMessage(userPhone, "❌ Sorry, we couldn't identify your account. Please try again.");
        return;
    }

    if (isAdvanced && (!customer.preferredLocationId)) {
        await sendMessage(userPhone, "👋 Please provide your **6 digit code or location name** to check if we service your area before checking out.");
        return;
    }

    let finalLocationId: number | null = customer.preferredLocationId;

    // Only require location if Advanced Stock Management is ON
    if (isAdvanced && !finalLocationId) {
        const firstLocation = await prisma.location.findFirst();
        finalLocationId = firstLocation?.id || null;

        if (finalLocationId === null) {
            await sendMessage(userPhone, "❌ Sorry, we cannot process your order as no service locations are defined.");
            return;
        }
    }

    try {
        // 2. Prepare order data
        const effectiveDeliveryFee = cartData.effectiveDeliveryFee ?? cartData.deliveryFee ?? 0;
        const subtotal = cartData.subtotal;
        const orderDiscount = cartData.orderDiscount ?? 0;
        const grandTotal = cartData.total;
        const appliedOrderPromoId: number | null = cartData.orderPromo?.promotionId ?? null;

        const totalWeight = cartData.items.reduce((sum: number, item: any) => {
            return sum + (item.product.weight * item.quantity);
        }, 0);

        const order = await prisma.order.create({
            data: {
                customerId: customer.id,
                locationId: finalLocationId as any,
                customerName: customer.name || 'WhatsApp Customer',
                whatsappNo: userPhone,
                deliveryAddress: (customer.address || null) as any,
                deliveryType: cartData.deliveryType,
                deliveryPincode: cartData.deliveryPincode,
                totalWeight: totalWeight,
                subtotal: subtotal,
                deliveryFee: effectiveDeliveryFee,
                grandTotal: grandTotal,
                discountAmount: orderDiscount,
                promotionId: appliedOrderPromoId,
                pickupSlotId: cartData.pickupSlotId,
                paymentMode: 'CASH',
                state: 'CREATED',
                items: {
                    create: cartData.items.map((item: any) => ({
                        productId: item.product.id,
                        productName: item.product.name,
                        quantity: item.quantity,
                        unitPrice: item.price,
                        originalUnitPrice: item.promoApplied ? item.originalPrice : null,
                        discountAmount: item.promoApplied ? (item.itemSaving * item.quantity) : 0,
                        subtotal: item.subtotal,
                    })),
                },
                stateHistory: {
                    create: [
                        {
                            state: 'CREATED',
                            timestamp: new Date(),
                            actor: 'WhatsApp System',
                        },
                    ],
                },
            },
        });

        // Increment usage count for all applied promotions
        const appliedPromoIds: number[] = [];
        for (const item of cartData.items) {
            if (item.promoApplied && item.promoPromotionId) {
                appliedPromoIds.push(item.promoPromotionId);
            }
        }
        if (appliedOrderPromoId) appliedPromoIds.push(appliedOrderPromoId);
        await incrementPromotionUsage([...new Set(appliedPromoIds)]);

        // Clear the cart directly derived from cartData ID to maintain the stock reservations
        // already held by the cart, transferring them to the new order.
        if (cartData.cart) {
            await prisma.cartItem.deleteMany({
                where: { cartId: cartData.cart.id },
            });
        }

        const message = formatOrderConfirmation(order);
        await sendMessage(userPhone, message);

        // Generate and send PayNow QR
        try {
            const qrResult = await generatePaymentQRForOrder(order.id);
            if (qrResult.success && qrResult.qrCodeUrl) {
                if (qrResult.qrCodeUrl.startsWith('http')) {
                    await sendImage(userPhone, qrResult.qrCodeUrl, "Scan this QR code to pay via PayNow");
                } else if (qrResult.qrCodeUrl.startsWith('data:image')) {
                    try {
                        const base64Data = qrResult.qrCodeUrl.split(',')[1];
                        const buffer = Buffer.from(base64Data, 'base64');
                        const mediaId = await uploadMedia(buffer, `qr_${order.id}.png`, 'image/png');
                        await sendImage(userPhone, mediaId, "Scan this QR code to pay via PayNow");
                    } catch (uploadError) {
                        console.error('Error uploading QR media:', uploadError);
                        await sendMessage(userPhone, "✅ Your payment QR is ready! Please check your payment link.");
                    }
                }

                // Start polling for payment status
                if (qrResult.paymentIntentId) {
                    paymentPollingService.startPolling(order.id, qrResult.paymentIntentId, userPhone);
                }
            } else {
                await sendMessage(userPhone, "⚠️ There is a problem . can you try again later");
            }
        } catch (qrError) {
            console.error('Error in QR generation during checkout:', qrError);
            await sendMessage(userPhone, "⚠️ There is a problem . can you try again later");
        }

        const buttons = createWelcomeButtons(isAdvanced);
        await sendInteractiveButtons(
            userPhone,
            'What would you like to do next?',
            buttons
        );
    } catch (error: any) {
        console.error('Error creating order:', error.message);
        await sendMessage(userPhone, config.errorMessage);
    }
}

async function handleClearCart(userPhone: any) {
    const result = await clearCart(userPhone);

    if (result.success) {
        await sendMessage(userPhone, '✅ Cart cleared successfully!');
        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;
        const buttons = createWelcomeButtons(isAdvanced);
        await sendInteractiveButtons(
            userPhone,
            'What would you like to do?',
            buttons
        );
    } else {
        await sendMessage(userPhone, `❌ ${result.message}`);
    }
}

async function handleHelp(userPhone: any) {
    const message = getHelpMessage();
    const settings = await getGeneralSettings();
    const isAdvanced = (settings as any)?.advancedStockManagement ?? true;
    const buttons = createWelcomeButtons(isAdvanced);
    await sendInteractiveButtons(userPhone, message, buttons);
}

async function handleChangeLocation(userPhone: any) {
    session.setUserIntent(userPhone, 'CHANGING_LOCATION');
    const message = '📍 *Change Delivery Location*\n\n' +
        'Please type your **6-digit Pincode** or **Location Name** to update your delivery area.';

    await sendMessage(userPhone, message);
}

async function handleManageItems(userPhone: any) {
    const cartData = await getCart(userPhone);

    if (!cartData.items || cartData.items.length === 0) {
        await sendMessage(userPhone, "🛒 Your cart is empty.");
        return;
    }

    const sections = createCartItemListSections(cartData.items);
    await sendInteractiveList(
        userPhone,
        '📝 Manage Cart Items',
        'Select an item to edit quantity or remove',
        'Select Item',
        sections
    );
}

async function handleCartItemSelection(productId: string, userPhone: any) {
    const product = await getProductById(Number(productId));
    if (!product) {
        await sendMessage(userPhone, "Product not found.");
        return;
    }

    const cartData = await getCart(userPhone);
    const cartItem = cartData.items.find((item: any) => item.product.id === Number(productId));

    if (!cartItem) {
        await sendMessage(userPhone, "Item not found in your cart.");
        return;
    }

    const message = `🛠️ *Managing Item*\n\n*${product.name}*\nQuantity: ${cartItem.quantity}\nTotal: $${(cartItem.price * cartItem.quantity).toFixed(2)}\n\nWhat would you like to do?`;

    const buttons = createCartItemManagementButtons(Number(productId));
    await sendInteractiveButtons(userPhone, message, buttons);
}

async function handleRemoveCartItem(productId: string, userPhone: any) {
    const { success, message } = await removeFromCart(userPhone, productId);

    if (success) {
        await sendMessage(userPhone, `✅ Removed from cart.`);
    } else {
        await sendMessage(userPhone, `❌ ${message}`);
    }

    return await handleViewCart(userPhone);
}

async function handleEditCartItemQty(productId: string, userPhone: any) {
    session.setUserIntent(userPhone, `SETTING_QUANTITY_${productId}`);
    await sendMessage(userPhone, `✏️ Please type the **new quantity** for this product (e.g., "5").`);
}

async function handlePendingQuantitySelection(productId: any, userPhone: any) {
    try {
        const qty = session.getPendingQuantity(userPhone) || 1;
        const result = await addToCart(userPhone, productId, qty);
        session.clearPendingQuantity(userPhone);

        if (result.success && result.product) {
            const p = result.product as any;
            const totalQty = result.quantity || qty;
            const price = Number(p.basePrice || p.priceAtAddition || 0);
            const subtotal = (price * totalQty).toFixed(2);
            const message = `✅ Added to cart!\n\n*${p.name}* x${totalQty} - $${subtotal}`;
            const buttons = createCartActionButtons();
            await sendInteractiveButtons(userPhone, message, buttons);
        } else {
            await sendMessage(userPhone, result.message || 'Error adding to cart.');
        }
    } catch (error: any) {
        console.error('Error in handlePendingQuantitySelection:', error.message);
        await sendMessage(userPhone, config.errorMessage);
    }
}

export async function handleViewOrder(orderId: any, userPhone: any) {
    try {
        const order = await prisma.order.findUnique({
            where: { id: parseInt(orderId, 10) },
            include: { items: true }
        });

        if (!order) {
            return await sendMessage(userPhone, `❌ Order #${orderId} not found.`);
        }

        const message = formatOrderStatus(order);
        const buttons = [{ id: 'browse_products', title: '🛍️ Shop Now' }, { id: 'help', title: '❓ Need Help' }];
        await sendInteractiveButtons(userPhone, message, buttons);
    } catch (error: any) {
        console.error('Error in handleViewOrder:', error.message);
        await sendMessage(userPhone, config.errorMessage);
    }
}

async function handlePickupSlotSelection(slotId: string, userPhone: any, profileName?: string) {
    await updateCartDeliveryOptions(userPhone, 'PICK_UP', null, 0, parseInt(slotId, 10));
    const cartData = await getCart(userPhone);
    const message = formatCartMessage(cartData) + '\n\nPlease review your Pick Up order below:';
    const buttons = createConfirmOrderButtons();
    return await sendInteractiveButtons(userPhone, message, buttons);
}

