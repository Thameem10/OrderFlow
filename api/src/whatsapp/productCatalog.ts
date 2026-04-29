import { prisma } from './config.js';
import { getProductsWithPromoPrices } from '../utils/promotionEngine.js';

export async function getGeneralSettings() {
    try {
        return await prisma.generalSetting.findFirst();
    } catch (error: any) {
        console.error('Error fetching general settings:', error.message);
        return null;
    }
}

export async function getAllProducts(locationIds?: number | number[]) {
    try {
        const where: any = { status: 'ACTIVE' };
        
        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

        if (locationIds && isAdvanced) {
            const ids = Array.isArray(locationIds) ? locationIds.map(Number) : [Number(locationIds)];
            where.productStocks = {
                some: {
                    locationId: { in: ids },
                    quantity: { gt: 0 }
                }
            };
        } else if (!isAdvanced) {
            where.quantity = { gt: 0 };
        }

        const rawProducts = await prisma.product.findMany({
            where,
            orderBy: { name: 'asc' },
            include: { 
                category: true,
                productStocks: {
                    where: { quantity: { gt: 0 } }
                }
            }
        });

        // Annotate products with active promotion prices
        return await getProductsWithPromoPrices(rawProducts as any[]);
    } catch (error: any) {
        console.error('Error fetching products:', error.message);
        return [];
    }
}

export async function getLocationsByPincode(pincode: string) {
    try {
        const locations = await prisma.location.findMany();
        return locations.filter((loc: any) => {
            const pincodes = loc.pincodes as any[];
            if (!Array.isArray(pincodes)) return false;
            // Robust check: convert both to string and trim
            return pincodes.some(p => String(p).trim() === String(pincode).trim());
        });
    } catch (error: any) {
        console.error('Error finding locations by pincode:', error.message);
        return [];
    }
}

export async function getLocationByPincode(pincode: string) {
    const matches = await getLocationsByPincode(pincode);
    return matches.length > 0 ? matches[0] : null;
}

export async function getLocationByName(name: string) {
    try {
        return await prisma.location.findFirst({
            where: {
                name: {
                    equals: name,
                    mode: 'insensitive',
                },
            },
        });
    } catch (error: any) {
        console.error('Error finding location by name:', error.message);
        return null;
    }
}

export async function findLocationMatches(name: string, threshold = 70) {
    try {
        const locations = await prisma.location.findMany();
        const matches = [];
        
        const nameLower = name.toLowerCase().trim();
        
        for (const loc of locations) {
            const locNameLower = loc.name.toLowerCase();
            
            // Calculate fuzzy scores using fuzzball (already used for products)
            const ratio = (await import('fuzzball')).ratio(nameLower, locNameLower);
            const partialRatio = (await import('fuzzball')).partial_ratio(nameLower, locNameLower);
            
            const bestScore = Math.max(ratio, partialRatio);
            
            if (bestScore >= threshold) {
                matches.push({ location: loc, score: bestScore });
            }
        }
        
        return matches.sort((a, b) => b.score - a.score);
    } catch (error: any) {
        console.error('Error finding fuzzy location matches:', error.message);
        return [];
    }
}

export async function getProductById(productId: any) {
    try {
        return await prisma.product.findFirst({
            where: {
                id: Number(productId),
                status: 'ACTIVE',
            },
        });
    } catch (error: any) {
        console.error('Error fetching product:', error.message);
        return null;
    }
}

export async function getProductByName(name: any) {
    try {
        return await prisma.product.findFirst({
            where: {
                name: {
                    contains: name,
                    mode: 'insensitive',
                },
                status: 'ACTIVE',
            },
        });
    } catch (error: any) {
        console.error('Error fetching product by name:', error.message);
        return null;
    }
}

export async function checkProductStock(productId: any, quantity: any, locationId?: any) {
    try {
        const product = await getProductById(productId);
        if (!product) {
            return { available: false, message: 'Product not found' };
        }

        if (!locationId) {
            // If no locationId provided, check global quantity
            const availableQuantity = product.quantity || 0;
            if (availableQuantity < quantity) {
                return {
                    available: false,
                    message: availableQuantity <= 0 ? 'Out of stock' : `Only ${availableQuantity} units available`,
                    currentStock: availableQuantity,
                };
            }
            return { available: true, product, currentStock: availableQuantity };
        }

        const stock = await prisma.productStock.findUnique({
            where: {
                productId_locationId: {
                    productId: Number(productId),
                    locationId: Number(locationId),
                },
            },
        });

        // Modified per requirements: Unpaid orders/carts (transQuantity) should not block
        // other users from ordering. Only confirmed payments (which reduce physical quantity)
        // should make stock unavailable.
        const availableQuantity = stock ? stock.quantity : 0;

        if (availableQuantity < quantity) {
            return {
                available: false,
                message: (stock?.quantity || 0) === 0 
                    ? 'Out of stock in your area' 
                    : availableQuantity <= 0
                        ? 'All available stock is currently reserved in other carts'
                        : `Only ${availableQuantity} units available`,
                currentStock: availableQuantity,
            };
        }

        return { available: true, product, currentStock: availableQuantity };
    } catch (error: any) {
        console.error('Error checking stock:', error.message);
        return { available: false, message: 'Error checking stock' };
    }
}

export async function updateProductStock(productId: any, quantityChange: any, locationId?: any) {
    try {
        return await prisma.$transaction(async (tx) => {
            if (!locationId) {
                const product = await tx.product.findUnique({
                    where: { id: Number(productId) },
                });

                if (!product) throw new Error('Product not found');

                // If quantityChange is negative, it's a reservation (increment transQuantity)
                // If quantityChange is positive, it's a release (decrement transQuantity)
                const currentTrans = (product as any).transQuantity || 0;
                const newTransQuantity = currentTrans + Math.abs(quantityChange);
                const finalTransQty = quantityChange < 0 
                    ? newTransQuantity 
                    : Math.max(0, currentTrans - quantityChange);

                if (quantityChange < 0 && (product.quantity - currentTrans) < Math.abs(quantityChange)) {
                    throw new Error('Insufficient available stock');
                }

                await tx.product.update({
                    where: { id: Number(productId) },
                    data: { transQuantity: finalTransQty } as any,
                });
                return true;
            }

            const stock = await tx.productStock.findUnique({
                where: {
                    productId_locationId: {
                        productId: Number(productId),
                        locationId: Number(locationId),
                    },
                },
            });

            if (!stock && quantityChange < 0) {
                throw new Error('Insufficient stock');
            }

            if (!stock) {
                if (quantityChange < 0) throw new Error('Insufficient stock');
                await tx.productStock.create({
                    data: {
                        productId: Number(productId),
                        locationId: Number(locationId),
                        quantity: 0,
                        transQuantity: Math.abs(quantityChange), // Reservation
                    },
                });
            } else {
                const newTransQuantity = stock.transQuantity + Math.abs(quantityChange);
                // When quantityChange is negative, it's a reservation (increment transQuantity)
                // When quantityChange is positive, it's a release (decrement transQuantity)
                const finalTransQty = quantityChange < 0 
                    ? newTransQuantity 
                    : Math.max(0, stock.transQuantity - quantityChange);

                if (quantityChange < 0 && (stock.quantity - stock.transQuantity) < Math.abs(quantityChange)) {
                    throw new Error('Insufficient available stock');
                }

                await tx.productStock.update({
                    where: { id: stock.id },
                    data: { transQuantity: finalTransQty },
                });
            }
            return true;
        });
    } catch (error: any) {
        console.error('Error updating stock reservation:', error.message);
        return false;
    }
}

export async function commitStockDeduction(productId: number, quantity: number, locationId?: number, tx?: any) {
    const client = tx || prisma;
    try {
        if (!locationId) {
            // Global Stock Mode
            return await client.product.update({
                where: { id: productId },
                data: {
                    quantity: { decrement: quantity },
                    transQuantity: { decrement: quantity }
                } as any
            });
        }

        // Location Stock Mode
        const stock = await client.productStock.findUnique({
            where: { productId_locationId: { productId, locationId } }
        });

        if (!stock) throw new Error('Stock record not found');

        return await client.productStock.update({
            where: { id: stock.id },
            data: {
                quantity: { decrement: quantity },
                transQuantity: { decrement: quantity }
            }
        });
    } catch (error: any) {
        console.error('Error committing stock deduction:', error.message);
        throw error;
    }
}

export async function getProductsByCategory(category: any) {
    try {
        return await prisma.product.findMany({
            where: {
                category,
                status: 'ACTIVE',
            },
            orderBy: { name: 'asc' },
        });
    } catch (error: any) {
        console.error('Error fetching products by category:', error.message);
        return [];
    }
}

export async function getAllCategories() {
    try {
        const products = await prisma.product.findMany({
            where: { status: 'ACTIVE' },
            select: { category: true },
            distinct: ['categoryId'],
        });

        return products
            .map(p => typeof p.category === 'object' ? p.category?.name : String(p.category))
            .filter(Boolean);
    } catch (error: any) {
        console.error('Error fetching categories:', error.message);
        return [];
    }
}
export async function findCategoryMatches(name: string, threshold = 70) {
    try {
        const categories = await getAllCategories();
        const matches = [];
        const nameLower = name.toLowerCase().trim();

        for (const cat of categories) {
            const catLower = cat.toLowerCase();
            // Using fuzzball for consistency with products and locations
            const ratio = (await import('fuzzball')).ratio(nameLower, catLower);
            const partialRatio = (await import('fuzzball')).partial_ratio(nameLower, catLower);
            const bestScore = Math.max(ratio, partialRatio);

            if (bestScore >= threshold) {
                matches.push({ category: cat, score: bestScore });
            }
        }

        return matches.sort((a, b) => b.score - a.score);
    } catch (error: any) {
        console.error('Error finding fuzzy category matches:', error.message);
        return [];
    }
}
