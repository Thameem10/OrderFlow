import { prisma, config } from './config.js';
import {
    parseMultipleItems,
    findBestProductMatch,
    findProductMatches,
    isCommand,
    extractRemoveProduct,
} from '../utils/whatsapp/textParser.js';
import { getAllProducts, getLocationByName, getLocationByPincode, getLocationsByPincode, findLocationMatches, getAllCategories, findCategoryMatches, getGeneralSettings } from './productCatalog.js';
import { addToCart, getCart, removeFromCart, clearCart, updateCartItemQuantity, updateCartDeliveryOptions } from './cartManager.js';
import {
    sendMessage,
    sendInteractiveButtons,
    sendInteractiveList,
} from './whatsappClient.js';
import {
    createCartActionButtons,
    createCartManagementButtons,
    createProductListSections,
    createCategoryListSections,
    formatCartMessage,
    getHelpMessage,
    createWelcomeButtons,
    createPendingQuantityListSections,
    createCheckoutTypeButtons,
    createConfirmOrderButtons,
    createUnitSelectionButtons
} from './interactiveButtons.js';
import { handleButtonClick, handleViewCart, handleCategorySelection, handleViewOrder } from './buttonHandler.js';
import { session } from './session.js';
import { syncCustomerProfile } from '../utils/whatsapp/customerSync.js';
import { resolveAddressFromPincode } from '../utils/whatsapp/addressResolver.js';

export async function processTextMessage(messageText: any, userPhone: any, profileName?: string) {
    try {
        messageText = messageText.trim();
        const command = isCommand(messageText);

        // 1. Always allow core commands (Reset, Help, Start, etc.) before any state-based logic
        if (command) {
            return await handleCommand(command, messageText, userPhone);
        }

        const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
        const hasLocation = !!(customer && customer.preferredLocationId);
        const intent = session.getUserIntent(userPhone);

        // Handle specific intents
        if (intent && intent.startsWith('SETTING_QUANTITY_')) {
            const productId = intent.replace('SETTING_QUANTITY_', '');
            const newQty = parseInt(messageText, 10);

            if (isNaN(newQty) || newQty < 0) {
                await sendMessage(userPhone, "❌ Invalid quantity. Please type a valid number or 0 to remove the item.");
                return;
            }

            const { success, message } = await updateCartItemQuantity(userPhone, Number(productId), newQty);
            session.clearUserIntent(userPhone);

            if (success) {
                await sendMessage(userPhone, `✅ Updated quantity successful.`);
                return await handleViewCart(userPhone);
            } else {
                await sendMessage(userPhone, `❌ ${message}`);
                return;
            }
        }

        if (intent === 'AWAITING_UNIT_NUMBER') {
            const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
            if (customer) {
                const currentAddress = customer.address || '';
                const newAddress = `${messageText}, ${currentAddress}`.trim();
                await prisma.customer.update({
                    where: { id: customer.id },
                    data: { address: newAddress }
                });
            }

            session.clearUserIntent(userPhone);
            const cartData = await getCart(userPhone);
            const message = formatCartMessage(cartData) + '\n\nPlease review your Delivery order below:';
            const buttons = createConfirmOrderButtons();
            return await sendInteractiveButtons(userPhone, message, buttons);
        }

        if (intent === 'AWAITING_DELIVERY_PINCODE') {
            const pincodeMatch = messageText.match(/^\d{6}$/);
            if (!pincodeMatch) {
                await sendMessage(userPhone, "❌ Invalid format. Please enter exactly a 6-digit Pincode.");
                return;
            }

            const pincode = pincodeMatch[0];
            const suffix = pincode.substring(4, 6); // Use the last two digits for delivery fee assignment

            const allCharges = await prisma.deliveryCharge.findMany();
            const match = allCharges.find(charge =>
                charge.pincodes.split(',').map(p => p.trim()).includes(suffix)
            );

            if (match) {
                session.clearUserIntent(userPhone);

                // Resolve full address from OneMap and update customer record
                const resolvedAddress = await resolveAddressFromPincode(pincode);
                if (resolvedAddress) {
                    await prisma.customer.updateMany({
                        where: { whatsappNo: userPhone },
                        data: { address: resolvedAddress }
                    });
                }

                await updateCartDeliveryOptions(userPhone, 'DELIVERY', pincode, match.amount);

                const addressMsg = resolvedAddress
                    ? `📍 *Address Found:*\n\n${resolvedAddress}`
                    : `📍 *Pincode:* ${pincode}`;

                const promptMessage = `${addressMsg}\n\nDo you have a unit number for this address?`;
                const buttons = createUnitSelectionButtons();
                session.setUserIntent(userPhone, 'AWAITING_UNIT_SELECTION');
                return await sendInteractiveButtons(userPhone, promptMessage, buttons);
            } else {
                session.clearUserIntent(userPhone);
                await sendMessage(userPhone, `❌ Sorry, we do not deliver to this pincode area (${pincode}).`);
                const buttons = createCheckoutTypeButtons();
                return await sendInteractiveButtons(userPhone, "Please select another option or try a different Pincode.", buttons);
            }
        }


        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

        // 2. State-based Flow: If NO location OR user is actively CHANGING location
        if (isAdvanced && (!hasLocation || intent === 'CHANGING_LOCATION')) {
            // Priority 1: Pincode (Direct match)
            if (await handlePincodeInput(messageText, userPhone, profileName)) return;

            // Priority 2: Exact Location Name
            if (await handleExactLocationName(messageText, userPhone, profileName)) return;

            // Priority 3: Fuzzy Suggestions (only if not a command)
            if (!command) {
                const fuzzyHandled = await handleFuzzyLocationInput(messageText, userPhone);
                if (fuzzyHandled) return;
            }

            // Fallback for location flow
            if (!hasLocation && !intent) {
                // VERY FIRST MESSAGE: Trigger full welcome flow
                return await handleWelcome(userPhone);
            }

            // Subsequent messages without location: Repeat prompt and EXIT
            const prompt = intent === 'CHANGING_LOCATION'
                ? "📍 Please provide a valid **6-digit Pincode** or **Location Name** to continue."
                : '📍 Please provide your **6-digit code or location name** to check if we service your area.';

            await sendMessage(userPhone, prompt);
            return;
        }

        // 3. Normal Flow: Location IS set and not in middle of a change

        // Allow changing location via Pincode even in normal flow
        if (await handlePincodeInput(messageText, userPhone, profileName)) return;


        // 4. Combined Suggestion Logic (Categories & Products)
        const categories = await getAllCategories();
        const matchedCategory = categories.find(cat => cat.toLowerCase() === messageText.toLowerCase());

        if (matchedCategory) {
            return await handleCategorySelection(matchedCategory, userPhone);
        }

        const isSingleWord = !messageText.includes(' ') && !messageText.includes(',');
        const products = await getAllProducts();
        const items = parseMultipleItems(messageText);

        // Check Fuzzy Categories
        const fuzzyCategories = await findCategoryMatches(messageText, 70);

        // Check Fuzzy Products (allow multi-word searches)
        let fuzzyProducts: any[] = [];
        if (items.length === 1 && items[0].product && !messageText.match(/\d/)) {
            fuzzyProducts = findProductMatches(items[0].product, products, 70);
        }

        // Handle High Confidence Match prioritization
        if (fuzzyCategories.length === 1 && fuzzyCategories[0].score >= 85 && fuzzyProducts.length === 0) {
            return await handleCategorySelection(fuzzyCategories[0].category, userPhone);
        }

        // Suggestions fallback if no exact match
        if (isSingleWord && (fuzzyCategories.length > 0 || fuzzyProducts.length > 0)) {
            const sections: any[] = [];

            if (fuzzyProducts.length > 0) {
                const productRows = fuzzyProducts.slice(0, 5).map(m => {
                    const price = `$${parseFloat(m.product.basePrice || 0).toFixed(2)}`;
                    return {
                        id: `product_${m.product.id}`,
                        title: m.product.name,
                        description: `${price}`
                    };
                });
                sections.push({
                    title: '📦 Products',
                    rows: productRows,
                });
            }

            if (fuzzyCategories.length > 0) {
                const categoryRows = fuzzyCategories.slice(0, 5).map(c => ({
                    id: `category_${c.category}`,
                    title: c.category,
                    description: `Browse items in ${c.category}`,
                }));
                sections.push({
                    title: '📂 Categories',
                    rows: categoryRows,
                });
            }

            if (sections.length > 0) {
                await sendInteractiveList(
                    userPhone,
                    '🛍️ Suggestions',
                    `I couldn't find an exact match for "${messageText}". Did you mean one of these?`,
                    'View Options',
                    sections
                );
                return;
            }
        }

        // 5. Handle Product Search / Add to Cart (Additive Logic)


        const results = [];
        for (const item of items) {
            let matchedProduct = null;
            if (item.product) {
                const matches = findProductMatches(item.product, products, 70);
                if (matches.length > 0) {
                    const bestScore = matches[0].score;
                    const topMatches = matches.filter(m => m.score === bestScore);

                    if (topMatches.length > 1 && bestScore >= 80) {
                        // Ambigous match: show suggestions for this specific item
                        const sections = [{
                            title: '📦 Matches Found',
                            rows: topMatches.slice(0, 10).map(m => ({
                                id: `product_${m.product.id}`,
                                title: m.product.name,
                                description: `$${parseFloat(m.product.basePrice || m.product.price || 0).toFixed(2)}`
                            }))
                        }];
                        await sendInteractiveList(
                            userPhone,
                            '📝 Select Product',
                            `I found multiple varieties for "${item.product}". Which one would you like?`,
                            'Select Item',
                            sections
                        );
                        return; // Stop and wait for selection
                    } else if (bestScore >= 90) {
                        matchedProduct = matches[0].product;
                    }
                }
            } else if (item.quantity > 0) {
                // Quantity specified without product (e.g. "add 3")
                const cartData = await getCart(userPhone);
                if (cartData.items.length === 0) {
                    results.push({ success: false, message: "Your cart is empty. Please select a product first.", requestedProduct: "Quantity Only" });
                    continue;
                } else if (cartData.items.length === 1) {
                    matchedProduct = cartData.items[0].product;
                } else {
                    // Multiple items in cart, ask user to select which one to add quantity to
                    session.setPendingQuantity(userPhone, item.quantity);
                    const sections = createPendingQuantityListSections(cartData.items);
                    await sendInteractiveList(
                        userPhone,
                        '📝 Select Product',
                        `Which product would you like to add ${item.quantity} to?`,
                        'Select Item',
                        sections
                    );
                    return; // Stop processing further items as we await selection
                }
            } else {
                const lastId = session.getLastViewedProduct(userPhone);
                if (lastId) matchedProduct = products.find(p => p.id === lastId);
            }

            if (matchedProduct) {
                const quantity = Math.max(1, item.quantity || 1);
                const result = await addToCart(userPhone, matchedProduct.id, quantity);
                results.push({ ...result, requestedProduct: item.product || matchedProduct.name, product: matchedProduct });
                session.setLastViewedProduct(userPhone, matchedProduct.id);
            } else {
                if (item.product) {
                    results.push({ success: false, message: `Product "${item.product}" not found`, requestedProduct: item.product });
                } else if (item.quantity > 0 && results.length === 0) {
                    // This is reached if cart was empty and we didn't continue above
                    results.push({ success: false, message: `Please select a product first to set a quantity of ${item.quantity}.`, requestedProduct: "Quantity" });
                }
            }
        }

        if (results.length > 0) {
            return await sendAddToCartResults(results, userPhone);
        }

        // Final fallback: No product or command identified
        await sendMessage(userPhone, "I couldn't identify any products or commands. Type 'help' for options.");
    } catch (error: any) {
        console.error('Error processing text message:', error.message);
        await sendMessage(userPhone, config.errorMessage);
    }
}
async function handleCommand(command: any, messageText: any, userPhone: any) {
    switch (command) {
        case 'cart':
        case 'show cart':
        case 'view cart':
        case 'my cart':
            return await handleButtonClick('view_cart', userPhone);

        case 'products':
        case 'catalog':
        case 'shop':
        case 'browse':
            return await handleButtonClick('browse_products', userPhone);

        case 'checkout':
        case 'place order':
        case 'confirm order':
        case 'order':
            return await handleButtonClick('checkout', userPhone);

        case 'view order':
        case 'my order':
        case 'order status':
            return await handleViewLatestOrder(userPhone);

        case 'clear cart':
        case 'empty cart':
        case 'clear all':
            return await handleButtonClick('clear_cart', userPhone);

        case 'clear chat':
        case 'clear session':
        case 'reset':
            return await handleClearChat(userPhone);

        case 'help':
        case 'commands':
            return await handleButtonClick('help', userPhone);

        case 'remove':
        case 'delete':
            return await handleRemoveItem(messageText, userPhone);

        case 'start':
        case 'hi':
        case 'hello':
        case 'hey':
            return await handleWelcome(userPhone);

        case 'location':
        case 'change location':
        case 'update location':
        case 'pincode':
            return await handleChangeLocation(userPhone);

        default:
            await sendMessage(userPhone, "I didn't understand that command. Type 'help' for available commands.");
    }
}

async function handleRemoveItem(messageText: any, userPhone: any) {
    const productName = extractRemoveProduct(messageText);

    if (!productName) {
        await sendMessage(userPhone, 'Please specify which product to remove. Example: "remove balloon"');
        return;
    }

    const products = await getAllProducts();
    const matchedProduct = findBestProductMatch(productName, products);

    if (!matchedProduct) {
        await sendMessage(userPhone, `Product "${productName}" not found in catalog.`);
        return;
    }

    const result = await removeFromCart(userPhone, matchedProduct.id);

    if (result.success) {
        await sendMessage(userPhone, `✅ Removed ${matchedProduct.name} from cart`);
        await handleButtonClick('view_cart', userPhone);
    } else {
        await sendMessage(userPhone, `❌ ${result.message}`);
    }
}

export async function handleWelcome(userPhone: any) {
    // Clear cart, location and reset session on every greeting to ensure a fresh start
    session.reset(userPhone);
    await clearCart(userPhone);
    await prisma.customer.updateMany({
        where: { whatsappNo: userPhone },
        data: {
            preferredLocationId: null as any,
            address: ''
        }
    });

    const settings = await getGeneralSettings();
    const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

    if (isAdvanced) {
        session.setUserIntent(userPhone, 'CHANGING_LOCATION');
        const welcomeMessage = '👋 Welcome to our Store!\n\n' +
            'Please provide your **6 digit code or location name** to check if we service your area.';
        await sendMessage(userPhone, welcomeMessage);
    } else {
        const welcomeMessage = '👋 Welcome to our Store!\n\n' +
            'You can browse our products and add them to your cart. Type "products" to see our catalog.';
        await sendMessage(userPhone, welcomeMessage);
        const { handleButtonClick } = await import('./buttonHandler.js');
        await handleButtonClick('browse_products', userPhone);
    }
}

async function handleChangeLocation(userPhone: any) {
    session.setUserIntent(userPhone, 'CHANGING_LOCATION');
    const message = '📍 *Change Delivery Location*\n\n' +
        'Please type your **6-digit Pincode** or **Location Name** to update your delivery area.';

    await sendMessage(userPhone, message);
}

async function handleClearChat(userPhone: any) {
    session.reset(userPhone);
    await clearCart(userPhone);

    // FULL RESET: Clear database location as well
    const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
    if (customer) {
        await prisma.customer.update({
            where: { id: customer.id },
            data: {
                preferredLocationId: null as any,
                address: ''
            }
        });
    }

    const message = '✅ *Full Reset Success!*\n\n' +
        'Your cart, chat session, and location have been cleared. You can start fresh now.';

    await sendMessage(userPhone, message);
    return await handleWelcome(userPhone);
}

async function handleViewLatestOrder(userPhone: string) {
    try {
        const order = await prisma.order.findFirst({
            where: { whatsappNo: userPhone },
            orderBy: { createdAt: 'desc' },
            include: { items: true }
        });

        if (!order) {
            return await sendMessage(userPhone, "📂 You haven't placed any orders yet. Type 'products' to start shopping!");
        }

        return await handleViewOrder(order.id.toString(), userPhone);
    } catch (error: any) {
        console.error('Error fetching latest order:', error.message);
        await sendMessage(userPhone, config.errorMessage);
    }
}

export async function sendAddToCartResults(results: any, userPhone: any) {
    const successResults = results.filter((r: any) => r.success);
    const failedResults = results.filter((r: any) => !r.success);

    if (successResults.length === 0 && failedResults.length === 0) {
        await sendMessage(userPhone, "I couldn't identify any products in your message. Type 'products' to browse.");
        return;
    }

    let finalMessage = '';

    if (successResults.length > 0) {
        finalMessage += '✅ *Cart updated!*\n\n';
        successResults.forEach((result: any) => {
            const price = Number(result.product.basePrice || result.product.price || result.priceAtAddition || 0);
            const totalQty = Number(result.quantity || 0);
            const subtotal = (price * totalQty).toFixed(2);
            finalMessage += `• ${result.product.name} x${totalQty} - $${subtotal}\n`;
        });


    }

    if (failedResults.length > 0) {
        if (finalMessage) finalMessage += '\n';
        finalMessage += '❌ *Could not add:*\n';
        failedResults.forEach((result: any) => {
            const name = result.requestedProduct || (result.product ? result.product.name : 'Product');
            finalMessage += `• ${name}: ${result.message}\n`;
        });
    }

    if (successResults.length > 0) {
        const buttons = createCartActionButtons();
        await sendInteractiveButtons(userPhone, finalMessage, buttons);
    } else if (failedResults.length > 0) {
        // If only failures, send as text (or we could use welcome buttons)
        finalMessage += "\nTry typing the product names clearly or browse our catalog.";
        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;
        const buttons = createWelcomeButtons(isAdvanced);
        await sendInteractiveButtons(userPhone, finalMessage, buttons);
    }
}
async function handlePincodeInput(messageText: any, userPhone: any, profileName?: string) {
    const pincodeMatch = messageText.match(/^\d{6}$/);
    if (!pincodeMatch) return false;

    const location = await getLocationByPincode(pincodeMatch[0]);
    if (location) {
        const allMatches = await getLocationsByPincode(pincodeMatch[0]);
        const locationNames = allMatches.map((l: any) => l.name).join(', ');

        // Resolve full address from OneMap
        const resolvedAddress = await resolveAddressFromPincode(pincodeMatch[0]);
        const addressUpdate = resolvedAddress || `Pincode: ${pincodeMatch[0]}`;

        const customer = await syncCustomerProfile(userPhone, profileName);

        if (customer) {
            await prisma.customer.update({
                where: { id: customer.id },
                data: {
                    preferredLocationId: location.id,
                    address: addressUpdate
                }
            });
        }

        session.clearUserIntent(userPhone);

        const locationMsg = allMatches.length > 1
            ? `📍 Pincode matches: *${locationNames}*\n\nYou can now browse products available across these areas.`
            : `📍 Location set to: *${location.name}*\n\nYou can now browse products available in your area.`;

        await sendMessage(userPhone, locationMsg);
        await handleButtonClick('browse_products', userPhone);
        return true;
    } else {
        await sendMessage(userPhone, `📍 Sorry, we do not currently service the pincode *${pincodeMatch[0]}*. Please try another area.`);
        return true;
    }
}

async function handleExactLocationName(messageText: any, userPhone: any, profileName?: string) {
    const locationByName = await getLocationByName(messageText);
    if (!locationByName) return false;

    const customer = await syncCustomerProfile(userPhone, profileName);

    if (customer) {
        await prisma.customer.update({
            where: { id: customer.id },
            data: {
                preferredLocationId: locationByName.id,
                address: `Location: ${locationByName.name}`
            }
        });
    }

    session.clearUserIntent(userPhone);

    const locationMsg = `📍 Location set to: *${locationByName.name}*\n\nYou can now browse products available in your area.`;
    await sendMessage(userPhone, locationMsg);
    await handleButtonClick('browse_products', userPhone);
    return true;
}

async function handleFuzzyLocationInput(messageText: any, userPhone: any) {
    const fuzzyMatches = await findLocationMatches(messageText, 70);
    if (fuzzyMatches.length > 0) {
        let msg = `📍 I couldn't find an exact match for "${messageText}". Did you mean one of these?\n\n`;
        fuzzyMatches.slice(0, 3).forEach(m => msg += `• ${m.location.name}\n`);
        msg += `\nPlease type the name exactly as shown.`;
        await sendMessage(userPhone, msg);
        return true;
    }
    return false;
}

async function handleLocationInput(messageText: any, userPhone: any) {
    // Keep this for compatibility if needed, but we use the specific helpers now
    if (await handlePincodeInput(messageText, userPhone)) return true;
    if (await handleExactLocationName(messageText, userPhone)) return true;
    if (await handleFuzzyLocationInput(messageText, userPhone)) return true;
    return false;
}
