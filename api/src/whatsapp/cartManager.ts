import { prisma } from './config.js';
import { getProductById, checkProductStock, updateProductStock, getLocationsByPincode, getGeneralSettings } from './productCatalog.js';
import { getActiveProductPromotions, applyProductPromotion, applyBestOrderPromotion } from '../utils/promotionEngine.js';

export async function getOrCreateCart(userPhone: any) {
    try {
        const existingCart = await prisma.cart.findFirst({
            where: {
                userPhone: userPhone,
                expiresAt: {
                    gt: new Date(),
                },
            },
            orderBy: {
                createdAt: 'desc',
            },
        });

        if (existingCart) {
            return existingCart;
        }

        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 24);

        return await prisma.cart.create({
            data: {
                userPhone: userPhone,
                expiresAt: expiresAt,
            },
        });
    } catch (error: any) {
        console.error('Error getting or creating cart:', error.message);
        throw error;
    }
}

export async function addToCart(userPhone: any, productId: any, quantity: any) {
    try {
        const cart = await getOrCreateCart(userPhone);
        const product = await getProductById(Number(productId));

        if (!product) {
            return { success: false, message: 'Product not found' };
        }

        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

        // 1. Get customer's preferred location (only if advanced stock is on)
        const customer = await prisma.customer.findFirst({
            where: { whatsappNo: userPhone }
        });

        if (isAdvanced && (!customer || !customer.preferredLocationId)) {
            return { success: false, message: 'Please set your location first before adding items to cart.' };
        }

        let servingLocationIds = (isAdvanced && customer?.preferredLocationId) ? [customer.preferredLocationId] : [];
        
        if (isAdvanced && customer?.address) {
            const pincodeMatch = customer.address.match(/Pincode:?\s*(\d{6})/i);
            if (pincodeMatch) {
                const locations = await getLocationsByPincode(pincodeMatch[1]);
                servingLocationIds = locations.map(l => l.id);
            }
        }

        // 2. Check stock
        let stockResult: any = { available: false, message: 'Out of stock' };
        let finalLocationId = isAdvanced ? servingLocationIds[0] : null;

        if (!isAdvanced) {
            stockResult = await checkProductStock(Number(productId), quantity);
        } else {
            for (const locId of servingLocationIds) {
                const result = await checkProductStock(Number(productId), quantity, locId);
                if (result.available) {
                    stockResult = result;
                    finalLocationId = locId;
                    break;
                } else if ((result.currentStock || 0) > (stockResult.currentStock || 0)) {
                    stockResult = result;
                }
            }
        }

        if (!stockResult.available) {
            return {
                success: false,
                message: stockResult.message,
            };
        }
        
        // 3. Resolve effective price (apply product-level promo if active)
        const promoMap = await getActiveProductPromotions([Number(productId)]);
        const promoEntry = promoMap.get(Number(productId));
        let effectivePrice = Number(product.basePrice);
        let promoInfoForCart: any = null;

        if (promoEntry) {
            // Fetch the stored discountValue for this promo
            const promoRecord = await prisma.promotion.findUnique({
                where: { id: promoEntry.promotionId },
                select: { discountValue: true },
            });
            const discountValue = promoRecord?.discountValue ?? 0;
            const computed = applyProductPromotion(Number(product.basePrice), promoEntry, discountValue);
            effectivePrice = computed.discountedPrice;
            promoInfoForCart = computed;
        }

        const locationId = finalLocationId;
        const existingItem = await prisma.cartItem.findUnique({
            where: {
                cartId_productId: {
                    cartId: cart.id,
                    productId: Number(productId),
                },
            },
        });

        if (existingItem) {
            const newQuantity = existingItem.quantity + quantity;

            const availableStock = stockResult.currentStock || 0;
            if (availableStock < quantity) {
                return {
                    success: false,
                    message: `Cannot add ${quantity} more. Only ${availableStock} more available`,
                };
            }

            await prisma.cartItem.update({
                where: { id: existingItem.id },
                data: {
                    quantity: newQuantity,
                    priceAtAddition: effectivePrice,
                    updatedAt: new Date(),
                },
            });

            // 4. Deduct stock (Reservation)
            await updateProductStock(Number(productId), -quantity, locationId);

            return {
                success: true,
                message: `Updated ${product.name} quantity to ${newQuantity}`,
                product,
                quantity: newQuantity,
                promoApplied: !!promoInfoForCart,
                promoInfo: promoInfoForCart,
                basePrice: Number(product.basePrice),
                effectivePrice,
            };
        } else {
            await prisma.cartItem.create({
                data: {
                    cartId: cart.id,
                    productId: Number(productId),
                    quantity: quantity,
                    priceAtAddition: effectivePrice,
                },
            });

            // 4. Deduct stock (Reservation)
            await updateProductStock(Number(productId), -quantity, locationId);

            return {
                success: true,
                message: `Added ${quantity} ${product.name}(s) to cart`,
                product,
                quantity,
                promoApplied: !!promoInfoForCart,
                promoInfo: promoInfoForCart,
                basePrice: Number(product.basePrice),
                effectivePrice,
            };
        }
    } catch (error: any) {
        console.error('Error adding to cart:', error.message);
        return { success: false, message: 'Error adding item to cart' };
    }
}

export async function getCart(userPhone: any) {
    try {
        const baseCart = await getOrCreateCart(userPhone);
        const cart = await prisma.cart.findUnique({
            where: { id: baseCart.id },
            include: { pickupSlot: true }
        });

        if (!cart) throw new Error('Cart not found after creation');

        const items = await prisma.cartItem.findMany({
            where: { cartId: cart.id },
            include: {
                product: true,
            },
        });

        // Build per-item enriched data with product-level promo info
        const productIds = items.map((item: any) => item.productId);
        const promoMap = productIds.length > 0
            ? await getActiveProductPromotions(productIds)
            : new Map();

        // Fetch discount values for matched promos
        const promoIds = [...new Set([...(promoMap as Map<number, any>).values()].map((v: any) => v.promotionId))];
        const promoDetails = promoIds.length > 0
            ? await prisma.promotion.findMany({ where: { id: { in: promoIds as number[] } }, select: { id: true, discountValue: true } })
            : [];
        const discountValueMap = new Map(promoDetails.map(p => [p.id, p.discountValue ?? 0]));

        const cartItems = items.map((item: any) => {
            const basePrice = Number(item.product.basePrice);
            const promoEntry = (promoMap as Map<number, any>).get(item.productId);
            let effectivePrice = item.priceAtAddition;
            const originalPrice = basePrice;
            let promoApplied = false;
            let promoLabel: string | null = null;
            let itemSaving = 0;

            if (promoEntry) {
                const discountValue = discountValueMap.get(promoEntry.promotionId) ?? 0;
                const computed = applyProductPromotion(basePrice, promoEntry, discountValue);
                effectivePrice = computed.discountedPrice;
                itemSaving = computed.discountAmount;
                promoApplied = true;
                promoLabel = promoEntry.discountType === 'PERCENTAGE_DISCOUNT'
                    ? `${discountValue}% Off`
                    : `-$${discountValue.toFixed(2)}`;
            }

            return {
                id: item.id,
                product: item.product,
                quantity: item.quantity,
                price: effectivePrice,
                originalPrice,
                promoApplied,
                promoLabel,
                promoPromotionId: promoEntry?.promotionId ?? null,
                itemSaving,
                subtotal: Number(effectivePrice) * item.quantity,
            };
        });

        const itemsSubtotal = cartItems.reduce((sum: number, item: any) => sum + item.subtotal, 0);
        const itemsDiscount = cartItems.reduce((sum: number, item: any) => sum + (item.itemSaving * item.quantity), 0);
        const deliveryFee = cart.deliveryFee || 0;

        // Evaluate order-level promotion
        const orderPromo = await applyBestOrderPromotion(itemsSubtotal, deliveryFee);

        const effectiveDeliveryFee = orderPromo.effectiveDeliveryFee;
        const orderDiscount = orderPromo.orderDiscountAmount;
        const grandTotal = itemsSubtotal - orderDiscount + effectiveDeliveryFee;

        return {
            cart,
            items: cartItems,
            subtotal: itemsSubtotal,
            itemsDiscount,
            orderDiscount,
            orderPromo,
            total: parseFloat(grandTotal.toFixed(2)),
            itemCount: cartItems.length,
            deliveryType: cart.deliveryType,
            deliveryPincode: cart.deliveryPincode,
            deliveryFee,
            effectiveDeliveryFee,
            pickupSlot: cart.pickupSlot,
            pickupSlotId: cart.pickupSlotId,
        };
    } catch (error: any) {
        console.error('Error getting cart:', error.message);
        return { cart: null, items: [], total: 0, subtotal: 0, itemsDiscount: 0, orderDiscount: 0, orderPromo: null, itemCount: 0, deliveryType: null, deliveryPincode: null, deliveryFee: 0, effectiveDeliveryFee: 0 };
    }
}

export async function updateCartDeliveryOptions(userPhone: any, deliveryType: string, deliveryPincode?: string | null, deliveryFee: number = 0, pickupSlotId?: number | null) {
    try {
        const cart = await getOrCreateCart(userPhone);
        await prisma.cart.update({
            where: { id: cart.id },
            data: {
                deliveryType,
                deliveryPincode,
                deliveryFee,
                pickupSlotId: pickupSlotId !== undefined ? pickupSlotId : undefined
            }
        });
        return { success: true };
    } catch (error: any) {
        console.error('Error updating cart delivery options:', error.message);
        return { success: false, message: 'Error updating delivery option' };
    }
}

export async function removeFromCart(userPhone: any, productId: any) {
    try {
        const cart = await getOrCreateCart(userPhone);

        const itemToDelete = await prisma.cartItem.findFirst({
            where: {
                cartId: cart.id,
                productId: Number(productId),
            },
            include: { product: true }
        });

        if (itemToDelete) {
            const settings = await getGeneralSettings();
            const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

            if (isAdvanced) {
                const customer = await prisma.customer.findFirst({
                    where: { whatsappNo: userPhone }
                });

                if (customer) {
                    const pincodeMatch = customer.address && customer.address.match(/Pincode:?\s*(\d{6})/i);
                    let replenishLocId = customer.preferredLocationId;
                    
                    if (pincodeMatch) {
                        const locations = await getLocationsByPincode(pincodeMatch[1]);
                        if (locations.length > 0) replenishLocId = locations[0].id;
                    }

                    await updateProductStock(Number(productId), itemToDelete.quantity, replenishLocId);
                }
            } else {
                await updateProductStock(Number(productId), itemToDelete.quantity);
            }

            await prisma.cartItem.delete({
                where: { id: itemToDelete.id },
            });
        }

        return { success: true, message: 'Item removed from cart' };
    } catch (error: any) {
        console.error('Error removing from cart:', error.message);
        return { success: false, message: 'Error removing item from cart' };
    }
}

export async function clearCart(userPhone: any) {
    try {
        const cart = await getOrCreateCart(userPhone);

        const items = await prisma.cartItem.findMany({
            where: { cartId: cart.id }
        });

        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

        if (isAdvanced) {
            const customer = await prisma.customer.findFirst({
                where: { whatsappNo: userPhone }
            });

            if (customer) {
                for (const item of items) {
                    if (customer.preferredLocationId) {
                        await updateProductStock(item.productId, item.quantity, customer.preferredLocationId);
                    }
                }
            }
        } else {
            for (const item of items) {
                await updateProductStock(item.productId, item.quantity);
            }
        }

        await prisma.cartItem.deleteMany({
            where: { cartId: cart.id },
        });

        return { success: true, message: 'Cart cleared successfully' };
    } catch (error: any) {
        console.error('Error clearing cart:', error.message);
        return { success: false, message: 'Error clearing cart' };
    }
}

export async function updateCartItemQuantity(userPhone: any, productId: any, newQuantity: any) {
    try {
        const cart = await getOrCreateCart(userPhone);
        const product = await getProductById(Number(productId));

        if (!product) {
            return { success: false, message: 'Product not found' };
        }

        if (newQuantity <= 0) {
            return await removeFromCart(userPhone, Number(productId));
        }

        const existingItem = await prisma.cartItem.findFirst({
            where: {
                cartId: cart.id,
                productId: Number(productId),
            }
        });

        if (!existingItem) {
            return { success: false, message: 'Item not in cart' };
        }

        const customer = await prisma.customer.findFirst({
            where: { whatsappNo: userPhone }
        });

        const quantityChange = newQuantity - existingItem.quantity;
        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

        if (isAdvanced && !customer) {
            return { success: false, message: 'Customer not found. Please set your location first.' };
        }

        if (quantityChange > 0) {
            let stockResult: any = { available: false, message: 'Out of stock' };
            let foundLocId = null;

            if (!isAdvanced) {
                stockResult = await checkProductStock(Number(productId), quantityChange);
            } else {
                const pincodeMatch = customer?.address && customer.address.match(/Pincode:?\s*(\d{6})/i);
                let servingLocIds = [customer?.preferredLocationId];
                if (pincodeMatch) {
                    const locs = await getLocationsByPincode(pincodeMatch[1]);
                    servingLocIds = locs.map(l => l.id);
                }

                for (const locId of servingLocIds) {
                    const res = await checkProductStock(Number(productId), quantityChange, locId);
                    if (res.available) {
                        stockResult = res;
                        foundLocId = locId;
                        break;
                    }
                }
            }

            if (!stockResult.available) {
                return { success: false, message: stockResult.message };
            }

            await prisma.cartItem.update({
                where: { id: existingItem.id },
                data: {
                    quantity: newQuantity,
                    updatedAt: new Date(),
                },
            });

            await updateProductStock(Number(productId), -quantityChange, isAdvanced ? (foundLocId || customer?.preferredLocationId) : undefined);
        } else if (quantityChange < 0) {
            // Replenish stock
            await prisma.cartItem.update({
                where: { id: existingItem.id },
                data: {
                    quantity: newQuantity,
                    updatedAt: new Date(),
                },
            });
            await updateProductStock(Number(productId), -quantityChange, isAdvanced ? customer?.preferredLocationId : undefined);
        }

        return {
            success: true,
            message: `Updated quantity to ${newQuantity}`,
        };
    } catch (error: any) {
        console.error('Error updating cart item:', error.message);
        return { success: false, message: 'Error updating item quantity' };
    }
}

export async function cleanupExpiredCarts() {
    try {
        await prisma.cart.deleteMany({
            where: {
                expiresAt: {
                    lt: new Date(),
                },
            },
        });
        console.log('Expired carts cleaned up');
    } catch (error: any) {
        console.error('Error cleaning up expired carts:', error.message);
    }
}

