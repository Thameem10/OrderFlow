/**
 * promotionEngine.ts
 *
 * Single source of truth for all promotion calculations.
 * Covers:
 *   - Product-level promotions (SPECIFIC_PRODUCTS + PERCENTAGE_DISCOUNT | FIXED_DISCOUNT)
 *   - Order-level promotions   (ORDER_TOTAL    + PERCENTAGE_DISCOUNT | FIXED_DISCOUNT | FREE_DELIVERY)
 *
 * Rules:
 *   1. Promotion must have status = 'ACTIVE'.
 *   2. Current timestamp must be within [validFrom, validUntil].
 *   3. Product promotions are applied per-item before order-level promotions.
 *   4. Only one order-level promotion is applied (the one yielding the highest discount).
 *   5. FREE_DELIVERY zeroes the delivery fee without touching the subtotal.
 */

import { prisma } from '../whatsapp/config.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ProductPromoResult {
    discountedPrice: number;
    discountAmount: number;
    promotionId: number;
    promotionName: string;
    discountType: 'PERCENTAGE_DISCOUNT' | 'FIXED_DISCOUNT';
}

export interface OrderPromoResult {
    orderDiscountAmount: number;
    effectiveDeliveryFee: number;
    promotionId: number | null;
    promotionName: string | null;
    promoType: 'PERCENTAGE_DISCOUNT' | 'FIXED_DISCOUNT' | 'FREE_DELIVERY' | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function isActive(promo: { status: string; validFrom: Date; validUntil: Date }): boolean {
    const now = new Date();
    return promo.status === 'ACTIVE' && promo.validFrom <= now && promo.validUntil >= now;
}

// ---------------------------------------------------------------------------
// Product-level promotions
// ---------------------------------------------------------------------------

/**
 * Returns a Map<productId, ProductPromoResult> for any products that have
 * an active product-level promotion right now.
 */
export async function getActiveProductPromotions(
    productIds: number[]
): Promise<Map<number, ProductPromoResult>> {
    const result = new Map<number, ProductPromoResult>();

    if (productIds.length === 0) return result;

    const promos = await prisma.promotion.findMany({
        where: {
            status: 'ACTIVE',
            applicability: 'SPECIFIC_PRODUCTS',
            type: { in: ['PERCENTAGE_DISCOUNT', 'FIXED_DISCOUNT'] },
            validFrom: { lte: new Date() },
            validUntil: { gte: new Date() },
            products: {
                some: { productId: { in: productIds } },
            },
        },
        include: {
            products: { select: { productId: true } },
        },
        orderBy: { discountValue: 'desc' }, // higher discount wins per product
    });

    for (const promo of promos) {
        for (const pp of promo.products) {
            if (!productIds.includes(pp.productId)) continue;
            if (result.has(pp.productId)) continue; // already has a higher promo

            // We'll compute actual discounted price when we know the base price;
            // store the promotion info here, calculation happens in applyProductPromotion.
            // But we need a placeholder – use a sentinel. Actually let's store the promo data.
            // The caller will call applyProductPromotion with the base price.
            result.set(pp.productId, {
                discountedPrice: 0,    // filled by caller via applyProductPromotion
                discountAmount: 0,     // filled by caller
                promotionId: promo.id,
                promotionName: promo.name,
                discountType: promo.type as 'PERCENTAGE_DISCOUNT' | 'FIXED_DISCOUNT',
            });
        }
    }

    return result;
}

/**
 * Computes the discounted price for a product given its base price and a promotion.
 */
export function applyProductPromotion(
    basePrice: number,
    promo: { discountType: 'PERCENTAGE_DISCOUNT' | 'FIXED_DISCOUNT'; promotionId: number; promotionName: string },
    discountValue: number
): ProductPromoResult {
    let discountedPrice: number;
    let discountAmount: number;

    if (promo.discountType === 'PERCENTAGE_DISCOUNT') {
        discountAmount = parseFloat(((basePrice * discountValue) / 100).toFixed(4));
        discountedPrice = Math.max(0, basePrice - discountAmount);
    } else {
        // FIXED_DISCOUNT
        discountAmount = Math.min(discountValue, basePrice);
        discountedPrice = Math.max(0, basePrice - discountAmount);
    }

    return {
        discountedPrice: parseFloat(discountedPrice.toFixed(2)),
        discountAmount: parseFloat(discountAmount.toFixed(2)),
        promotionId: promo.promotionId,
        promotionName: promo.promotionName,
        discountType: promo.discountType,
    };
}

/**
 * Convenience: given a list of products (with id and basePrice), returns each
 * product annotated with promoPrice info if a promotion is active.
 */
export async function getProductsWithPromoPrices(
    products: Array<{ id: number; basePrice: number; [key: string]: any }>
): Promise<Array<{ id: number; basePrice: number; promoPrice: number | null; promoSaving: number; promoLabel: string | null; [key: string]: any }>> {
    const ids = products.map(p => p.id);
    const promoMap = await getActiveProductPromotions(ids);

    // Fetch discount values for matched promotions
    const promoIds = [...new Set([...promoMap.values()].map(v => v.promotionId))];
    const promoDetails = promoIds.length > 0
        ? await prisma.promotion.findMany({ where: { id: { in: promoIds } }, select: { id: true, discountValue: true } })
        : [];
    const discountValueMap = new Map(promoDetails.map(p => [p.id, p.discountValue ?? 0]));

    return products.map(product => {
        const promoInfo = promoMap.get(product.id);
        if (!promoInfo) {
            return { ...product, promoPrice: null, promoSaving: 0, promoLabel: null };
        }

        const discountValue = discountValueMap.get(promoInfo.promotionId) ?? 0;
        const computed = applyProductPromotion(product.basePrice, promoInfo, discountValue);

        const label = promoInfo.discountType === 'PERCENTAGE_DISCOUNT'
            ? `${discountValue}% Off`
            : `-$${discountValue.toFixed(2)}`;

        return {
            ...product,
            promoPrice: computed.discountedPrice,
            promoSaving: computed.discountAmount,
            promoLabel: label,
            _promoInfo: { ...promoInfo, discountValue },
        };
    });
}

// ---------------------------------------------------------------------------
// Order-level promotions
// ---------------------------------------------------------------------------

/**
 * Fetches all currently active ORDER_TOTAL promotions.
 */
export async function getActiveOrderPromotions() {
    return prisma.promotion.findMany({
        where: {
            status: 'ACTIVE',
            applicability: 'ORDER_TOTAL',
            validFrom: { lte: new Date() },
            validUntil: { gte: new Date() },
        },
        orderBy: { discountValue: 'desc' },
    });
}

/**
 * Given a cart subtotal and current delivery fee, evaluates all active order-level
 * promotions and returns the best applicable result.
 *
 * Only ONE order-level promotion is applied (the one with the highest benefit).
 */
export async function applyBestOrderPromotion(
    subtotal: number,
    deliveryFee: number
): Promise<OrderPromoResult> {
    const promos = await getActiveOrderPromotions();

    let bestResult: OrderPromoResult = {
        orderDiscountAmount: 0,
        effectiveDeliveryFee: deliveryFee,
        promotionId: null,
        promotionName: null,
        promoType: null,
    };

    for (const promo of promos) {
        const threshold = promo.minOrderAmount ?? 0;
        if (subtotal < threshold) continue; // threshold not met

        let discountAmount = 0;
        let effectiveDeliveryFee = deliveryFee;

        if (promo.type === 'FREE_DELIVERY') {
            // No subtotal discount; delivery becomes 0
            discountAmount = 0; // discount on subtotal is 0
            effectiveDeliveryFee = 0;
        } else if (promo.type === 'PERCENTAGE_DISCOUNT') {
            discountAmount = parseFloat(((subtotal * (promo.discountValue ?? 0)) / 100).toFixed(2));
        } else if (promo.type === 'FIXED_DISCOUNT') {
            discountAmount = parseFloat(Math.min(promo.discountValue ?? 0, subtotal).toFixed(2));
        }

        // Compare total saving (subtotal discount + delivery saving)
        const totalSaving = discountAmount + (deliveryFee - effectiveDeliveryFee);
        const bestSaving = bestResult.orderDiscountAmount + (deliveryFee - bestResult.effectiveDeliveryFee);

        if (bestResult.promotionId === null || totalSaving > bestSaving) {
            bestResult = {
                orderDiscountAmount: discountAmount,
                effectiveDeliveryFee,
                promotionId: promo.id,
                promotionName: promo.name,
                promoType: promo.type as 'PERCENTAGE_DISCOUNT' | 'FIXED_DISCOUNT' | 'FREE_DELIVERY',
            };
        }
    }

    return bestResult;
}

// ---------------------------------------------------------------------------
// Usage count tracking
// ---------------------------------------------------------------------------

/**
 * Increments the usageCount for a list of promotion IDs.
 * Call this after an order is confirmed.
 */
export async function incrementPromotionUsage(promotionIds: number[]): Promise<void> {
    if (promotionIds.length === 0) return;
    await prisma.promotion.updateMany({
        where: { id: { in: promotionIds } },
        data: { usageCount: { increment: 1 } },
    });
}
