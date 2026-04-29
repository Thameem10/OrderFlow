import { config } from './config.js';
import { processTextMessage } from './messageProcessor.js';
import { processVoiceMessage } from './voiceProcessor.js';
import { handleButtonClick, handleListSelection } from './buttonHandler.js';
import { markAsRead, sendMessage, downloadMedia } from './whatsappClient.js';
import { processImageMessage } from './imageProcessor.js';
import { getAllProducts } from './productCatalog.js';
import { findBestProductMatch } from '../utils/whatsapp/textParser.js';
import { addToCart } from './cartManager.js';
import { prisma } from './config.js';
import { syncCustomerProfile } from '../utils/whatsapp/customerSync.js';

export function verifyWebhook(req: any, res: any) {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === config.whatsapp.verifyToken) {
        console.log('Webhook verified successfully');
        res.status(200).send(challenge);
    } else {
        console.error('Webhook verification failed');
        res.sendStatus(403);
    }
}

export async function handleIncomingMessage(req: any, res: any) {
    const body = req.body;

    if (body.object !== 'whatsapp_business_account') {
        return res.sendStatus(404);
    }

    // 1. Respond to WhatsApp immediately to prevent retries
    res.sendStatus(200);

    // 2. Process in background
    (async () => {
        try {
            const entries = body.entry || [];

            for (const entry of entries) {
                const changes = entry.changes || [];

                for (const change of changes) {
                    const value = change.value;

                    if (!value.messages || value.messages.length === 0) {
                        continue;
                    }

                    for (const message of value.messages) {
                        const userPhone = message.from;
                        const messageId = message.id;
                        const messageType = message.type;
                        const contact = value.contacts?.find((c: any) => c.wa_id === userPhone);
                        const profileName = contact?.profile?.name;

                        // Sync customer profile name if available
                        await syncCustomerProfile(userPhone, profileName);

                        console.log(`[${new Date().toISOString()}] processing ${messageType} from ${userPhone}`);

                        await markAsRead(messageId);

                        if (messageType === 'text') {
                            const messageText = message.text.body;
                            await processTextMessage(messageText, userPhone, profileName);
                        } else if (messageType === 'audio' || messageType === 'voice') {
                            await handleVoiceMessage(message, userPhone, profileName);
                        } else if (messageType === 'image') {
                            await handleImageMessage(message, userPhone, profileName);
                        } else if (messageType === 'interactive') {
                            await handleInteractiveMessage(message, userPhone, profileName);
                        } else {
                            await sendMessage(
                                userPhone,
                                "I can only process text messages and voice notes. Type 'help' for available commands."
                            );
                        }
                    }
                }
            }
        } catch (error: any) {
            console.error('Error handling webhook in background:', error.message);
            // If we can identify the user, try to send them the error message
            try {
                const userPhone = body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.from;
                if (userPhone) {
                    await sendMessage(userPhone, config.errorMessage);
                }
            } catch (innerError) {
                console.error('Failed to send error message to user:', innerError);
            }
        }
    })();
}

async function handleVoiceMessage(message: any, userPhone: any, profileName?: string) {
    try {
        const mediaId = message.audio?.id || message.voice?.id;

        const { session } = await import('./session.js');
        const intent = session.getUserIntent(userPhone);
        const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });

        const { getGeneralSettings } = await import('./productCatalog.js');
        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

        if (isAdvanced && (!customer || !customer.preferredLocationId)) {
            if (!intent) {
                const { handleWelcome } = await import('./messageProcessor.js');
                await handleWelcome(userPhone);
                return;
            }
            await sendMessage(userPhone, '📍 Please provide your **6-digit Pincode** or **Location Name** to continue.');
            return;
        }

        await sendMessage(userPhone, '🎤 Processing your voice message...');

        const result = await processVoiceMessage(mediaId);

        if (result.type === 'SUCCESS') {
            console.log(`Transcribed text: ${result.transcription}`);

            const results = [];
            for (const item of result.items) {
                const quantity = Math.max(1, item.quantity || 1);
                const addResult = await addToCart(userPhone, item.product.id, quantity);
                results.push({ ...addResult, product: item.product });
            }

            const { sendAddToCartResults } = await import('./messageProcessor.js');
            console.log(`Adding ${results.length} items to cart for ${userPhone}`);
            await sendAddToCartResults(results, userPhone);
        } else if (result.type === 'SUGGESTIONS') {
            const msg = `🤔 I'm not entirely sure, but did you mean one of these products?\n\n`;

            const { createProductListSections } = await import('./interactiveButtons.js');
            const { sendInteractiveList } = await import('./whatsappClient.js');

            const sections = createProductListSections(result.suggestions);
            await sendInteractiveList(
                userPhone,
                '❓ Suggestions',
                `Matching products for "${result.original}":`,
                'View Suggestions',
                sections
            );
        }
    } catch (error: any) {
        console.error('Error handling voice message:', error.message);
        await sendMessage(userPhone, config.errorMessage);
    }
}

async function handleInteractiveMessage(message: any, userPhone: any, profileName?: string) {
    try {
        const interactive = message.interactive;

        if (interactive.type === 'button_reply') {
            const buttonId = interactive.button_reply.id;
            await handleButtonClick(buttonId, userPhone, profileName);
        } else if (interactive.type === 'list_reply') {
            const listItemId = interactive.list_reply.id;
            await handleListSelection(listItemId, userPhone, profileName);
        }
    } catch (error: any) {
        console.error('Error handling interactive message:', error.message);
        await sendMessage(userPhone, config.errorMessage);
    }
}

async function handleImageMessage(message: any, userPhone: any, profileName?: string) {
    try {
        const mediaId = message.image?.id;
        if (!mediaId) {
            await sendMessage(userPhone, 'Could not process image. Please try again.');
            return;
        }

        // Check if user has a location set
        const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
        const { session } = await import('./session.js');
        const intent = session.getUserIntent(userPhone);

        const { getGeneralSettings } = await import('./productCatalog.js');
        const settings = await getGeneralSettings();
        const isAdvanced = (settings as any)?.advancedStockManagement ?? true;

        if (isAdvanced && (!customer || !customer.preferredLocationId)) {
            if (!intent) {
                const { handleWelcome } = await import('./messageProcessor.js');
                await handleWelcome(userPhone);
                return;
            }
            await sendMessage(userPhone, "👋 Please provide your **6 digit code or location name** to check area service before uploading lists.");
            return;
        }

        await sendMessage(userPhone, '🖼️ Analyzing your shopping list image...');

        const imageBuffer = await downloadMedia(mediaId);
        const extractedItems = await processImageMessage(imageBuffer);


        if (extractedItems.length === 0) {
            await sendMessage(userPhone, "I couldn't identify any products from your image. Please try a clearer photo or type the list.");
            return;
        }

        const products = await getAllProducts();
        const results = [];

        for (const item of extractedItems) {
            const matchedProduct = findBestProductMatch(item.product, products);
            if (matchedProduct) {
                const quantity = Math.max(1, item.quantity || 1);
                const result = await addToCart(userPhone, matchedProduct.id, quantity);
                results.push({ ...result, requestedProduct: item.product, product: matchedProduct });
            } else {
                results.push({
                    success: false,
                    message: `Product "${item.product}" not found`,
                    requestedProduct: item.product,
                });
            }
        }

        // We need the sendAddToCartResults function. Since it's in messageProcessor, 
        // we can either move it to a utility or just import it.
        // For simplicity and to avoid circular deps if any, I'll use a local version or import carefully.
        const { sendAddToCartResults } = await import('./messageProcessor.js');
        console.log(`Adding ${results.length} items to cart for ${userPhone} from image`);
        await sendAddToCartResults(results, userPhone);

    } catch (error: any) {
        console.error('Error handling image message:', error.message);
        await sendMessage(userPhone, config.errorMessage);
    }
}
