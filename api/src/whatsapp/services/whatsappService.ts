import { prisma } from '../../config/db.js';
import { env } from '../../config/env.js';
import OpenAI from 'openai';
import fs from 'fs';
import path from 'path';
import os from 'os';
import {
  sendMessage,
  sendInteractiveButtons,
  sendInteractiveList,
  downloadMedia,
  markAsRead
} from '../../utils/whatsapp/whatsappClient.js';
import { processImageMessage } from '../../whatsapp/imageProcessor.js';
import { getCart } from '../../whatsapp/cartManager.js';
import {
  parseMultipleItems,
  findBestProductMatch,
  findProductMatches,
  isCommand,
  extractRemoveProduct
} from '../../utils/whatsapp/textParser.js';
import { getLocationByPincode, getLocationByName } from '../../whatsapp/productCatalog.js';
import { session } from '../../whatsapp/session.js';
import {
  createProductQuantityButtons,
  createCartActionButtons,
  createCartManagementButtons,
  createProductListSections,
  formatCartMessage,
  formatProductDetails,
  formatOrderConfirmation,
  getHelpMessage,
  createWelcomeButtons
} from '../../utils/whatsapp/interactiveButtons.js';
import { extractItemsFromTranscript } from '../../utils/whatsapp/transcriptParser.js';

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
});

export class WhatsAppService {
  /**
   * Main entry point for processing incoming text messages
   */
  static async processTextMessage(messageText: string, userPhone: string) {
    try {
      messageText = messageText.trim();

      // Check if message is a pincode or location name
      const locationMatches = await this.handleLocationInput(messageText, userPhone);
      if (locationMatches) return;

      const command = isCommand(messageText);

      if (command) {
        return await this.handleCommand(command, messageText, userPhone);
      }

      // Check if user has a location set before allowing to order
      const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
      if (!customer || !customer.preferredLocationId) {
        await sendMessage(userPhone, "👋 Welcome! Please provide your **6 digit code or location name** to check if we service your area before ordering.");
        return;
      }

      const items = parseMultipleItems(messageText);
      const products = await prisma.product.findMany({
        where: { status: 'ACTIVE' },
        include: { category: true, productStocks: true },
      });

      // Special case: Single item keyword search with multiple possible matches
      if (items.length === 1 && items[0].product && !messageText.includes(',') && !messageText.match(/\d+\s*qty/i) && !messageText.match(/\d+\s*x/i)) {
        const matches = findProductMatches(items[0].product, products, 50);

        if (matches.length > 1) {
          const matchedProducts = matches.map(m => m.product);
          const sections = createProductListSections(matchedProducts);
          await sendInteractiveList(
            userPhone,
            '🔍 Similar Products',
            `I found multiple products matching "${items[0].product}". Select one:`,
            'View Options',
            sections
          );
          return;
        }
      }

      const results: any[] = [];

      for (const item of items) {
        let matchedProduct = null;

        if (item.product) {
          matchedProduct = findBestProductMatch(item.product, products);
        } else {
          // Handle "Add 3" case - look for last viewed product
          const lastId = session.getLastViewedProduct(userPhone);
          if (lastId) {
            matchedProduct = products.find(p => p.id === lastId);
          }
        }

        if (matchedProduct) {
          const result = await this.addToCart(userPhone, matchedProduct.id, item.quantity);
          results.push({ ...result, requestedProduct: item.product || matchedProduct.name, product: matchedProduct });
        } else {
          results.push({
            success: false,
            message: item.product ? `Product "${item.product}" not found` : 'Please specify which product to add (e.g., "Add 3 Sun Flower Oil")',
            requestedProduct: item.product || 'Add',
          });
        }
      }

      return await this.sendAddToCartResults(results, userPhone);
    } catch (error: any) {
      console.error('Error processing text message:', error.message);
      await sendMessage(userPhone, 'An error occurred processing your message. Please try again.');
    }
  }

  /**
   * Handle PINCODE / Location input
   */
  static async handleLocationInput(messageText: string, userPhone: string) {
    const pincodeMatch = messageText.match(/^\d{6}$/);
    let location = null;

    if (pincodeMatch) {
      location = await getLocationByPincode(pincodeMatch[0]);
    } else {
      // Try location name if it's short (1-2 words)
      if (messageText.split(' ').length <= 2) {
        location = await getLocationByName(messageText);
      }
    }

    if (!location) {
      const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
      const hasLocation = customer && customer.preferredLocationId;

      // If it's a 6-digit pincode OR if the input looks like a location attempt (1-2 words)
      if (pincodeMatch || (messageText.split(' ').length <= 2 && !isCommand(messageText))) {
        // Double check if it's a product before declaring it a failed location
        const products = await prisma.product.findMany({ where: { status: 'ACTIVE' } });
        const productMatch = findBestProductMatch(messageText, products, 80);

        if (!productMatch) {
          await sendMessage(userPhone, "we are not currently service this location");
          return true;
        }
      }
      return false;
    }

    // Update or create customer with preferred location
    const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
    const addressUpdate = pincodeMatch ? `Pincode: ${pincodeMatch[0]}` : `Location: ${location.name}`;

    if (customer) {
      await prisma.customer.update({
        where: { id: customer.id },
        data: {
          preferredLocationId: location.id,
          address: addressUpdate
        }
      });
    } else {
      await prisma.customer.create({
        data: {
          name: 'WhatsApp User',
          whatsappNo: userPhone,
          address: addressUpdate,
          preferredLocationId: location.id
        }
      });
    }

    const welcomeMessage = `✅ Great! We service your area (${location.name}).\n\nWhat would you like to do?`;
    const buttons = createWelcomeButtons();
    await sendInteractiveButtons(userPhone, welcomeMessage, buttons);
    return true;
  }

  /**
   * Handle specific bot commands
   */
  static async handleCommand(command: string, messageText: string, userPhone: string) {
    switch (command) {
      case 'cart':
      case 'show cart':
      case 'view cart':
      case 'my cart':
        return await this.handleViewCart(userPhone);

      case 'products':
      case 'catalog':
      case 'shop':
      case 'browse':
        return await this.handleBrowseProducts(userPhone);

      case 'checkout':
      case 'place order':
      case 'confirm order':
      case 'order':
        return await this.handleCheckout(userPhone);

      case 'clear cart':
      case 'empty cart':
      case 'clear all':
        return await this.handleClearCart(userPhone);

      case 'help':
      case 'commands':
        const helpMsg = getHelpMessage();
        const welcomeButtons = createWelcomeButtons();
        await sendInteractiveButtons(userPhone, helpMsg, welcomeButtons);
        break;

      case 'remove':
      case 'delete':
        const productName = extractRemoveProduct(messageText);
        if (!productName) {
          await sendMessage(userPhone, 'Please specify which product to remove. Example: "remove balloon"');
          return;
        }
        const products = await prisma.product.findMany({ where: { status: 'ACTIVE' } });
        const matchedProduct = findBestProductMatch(productName, products);
        if (!matchedProduct) {
          await sendMessage(userPhone, `Product "${productName}" not found in catalog.`);
          return;
        }
        const removeResult = await this.removeFromCart(userPhone, matchedProduct.id);
        if (removeResult.success) {
          await sendMessage(userPhone, `✅ Removed ${matchedProduct.name} from cart`);
          await this.handleViewCart(userPhone);
        } else {
          await sendMessage(userPhone, `❌ Error removing item from cart`);
        }
        break;

      case 'start':
      case 'hi':
      case 'hello':
      case 'hey':
        session.reset(userPhone);
        await prisma.customer.updateMany({
          where: { whatsappNo: userPhone },
          data: { preferredLocationId: null }
        });
        await sendMessage(userPhone, "👋 Welcome to our Store!\n\nPlease provide your **6 digit code or location name** to check if we service your area.");
        break;

      default:
        await sendMessage(userPhone, "I didn't understand that command. Type 'help' for available commands.");
    }
  }

  /**
   * Process voice/audio messages using OpenAI Whisper
   */
  static async processVoiceMessage(mediaId: string, userPhone: string) {
    try {
      await sendMessage(userPhone, '🎤 Processing your voice message...');
      const audioBuffer = await downloadMedia(mediaId);
      const tempPath = path.join(os.tmpdir(), `audio_${Date.now()}.ogg`);
      fs.writeFileSync(tempPath, audioBuffer);

      const transcription = await openai.audio.transcriptions.create({
        file: fs.createReadStream(tempPath),
        model: 'whisper-1',
        language: 'en',
      });

      fs.unlinkSync(tempPath);

      if (transcription.text) {
        console.log(`Transcribed text: ${transcription.text}`);

        // First check if it's a command (like "check my cart")
        const command = isCommand(transcription.text);
        if (command) {
          return await this.handleCommand(command, transcription.text, userPhone);
        }

        // Otherwise process as an order
        const extractedItems = await extractItemsFromTranscript(transcription.text);

        if (extractedItems.length === 0) {
          // Fallback to basic text parsing if LLM failed or found nothing
          return await this.processTextMessage(transcription.text, userPhone);
        }

        const products = await prisma.product.findMany({
          where: { status: 'ACTIVE' },
          include: { category: true, productStocks: true },
        });

        const results: any[] = [];

        for (const item of extractedItems) {
          // Construct a rich search term from extracted fields
          const searchTerm = [item.brand, item.product_name, item.size, item.color, item.variant]
            .filter(Boolean)
            .join(' ');

          const matchedProduct = findBestProductMatch(searchTerm, products);

          if (matchedProduct) {
            const result = await this.addToCart(userPhone, matchedProduct.id, item.quantity);
            results.push({
              ...result,
              requestedProduct: searchTerm,
              product: matchedProduct,
              specialInstructions: item.special_instructions
            });
          } else {
            results.push({
              success: false,
              message: `Product "${item.product_name || 'unknown'}" not found`,
              requestedProduct: searchTerm,
            });
          }
        }

        return await this.sendAddToCartResults(results, userPhone);
      } else {
        await sendMessage(userPhone, '❌ Could not understand voice message. Please try sending a text message instead.');
      }
    } catch (error: any) {
      console.error('Error processing voice message:', error.message);
      await sendMessage(userPhone, '❌ Error processing voice message. Please try again.');
    }
  }

  /**
   * Handle image message (extract shopping list from image)
   */
  static async handleImageMessage(message: any, userPhone: string) {
    try {
      const mediaId = message.image?.id;
      if (!mediaId) {
        await sendMessage(userPhone, 'Could not process image. Please try again.');
        return;
      }

      // Check if user has a location set
      const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
      if (!customer || !customer.preferredLocationId) {
        await sendMessage(userPhone, "👋 Welcome! Please provide your **6 digit code or location name** to check area service before uploading lists.");
        return;
      }

      await sendMessage(userPhone, '🖼️ Analyzing your shopping list image...');

      const imageBuffer = await downloadMedia(mediaId);
      const extractedItems = await processImageMessage(imageBuffer);

      if (extractedItems.length === 0) {
        await sendMessage(userPhone, "I couldn't identify any products from your image. Please try a clearer photo or type the list.");
        return;
      }

      const products = await prisma.product.findMany({
        where: { status: 'ACTIVE' },
        include: { category: true, productStocks: true },
      });

      const results: any[] = [];

      for (const item of extractedItems) {
        const matchedProduct = findBestProductMatch(item.product, products);
        if (matchedProduct) {
          const result = await this.addToCart(userPhone, matchedProduct.id, item.quantity);
          results.push({ ...result, requestedProduct: item.product, product: matchedProduct });
        } else {
          results.push({
            success: false,
            message: `Product "${item.product}" not found`,
            requestedProduct: item.product,
          });
        }
      }

      await this.sendAddToCartResults(results, userPhone);

    } catch (error: any) {
      console.error('Error handling image message:', error.message);
      await sendMessage(userPhone, '❌ Error processing image. Please try again.');
    }
  }

  /**
   * Handle interactive button clicks
   */
  static async handleButtonClick(buttonId: string, userPhone: string) {
    if (buttonId.startsWith('add_')) {
      const parts = buttonId.split('_');
      if (parts.length === 3) {
        const productId = parseInt(parts[1], 10);
        const quantity = parseInt(parts[2], 10);

        // Check if user has a location set
        const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
        if (!customer || !customer.preferredLocationId) {
          await sendMessage(userPhone, "👋 Please provide your **6 digit code or location name** to check if we service your area before adding items to your cart.");
          return;
        }

        const result = await this.addToCart(userPhone, productId, quantity);
        if (result.success && result.product) {
          const subtotal = (result.product.basePrice * quantity).toFixed(2);
          const message = `✅ Added to cart!\n\n${result.product.name} x${quantity} - $${subtotal}`;
          const buttons = createCartActionButtons();
          await sendInteractiveButtons(userPhone, message, buttons);
        } else {
          await sendMessage(userPhone, `❌ ${result.success ? 'Unknown error' : 'Could not add to cart'}`);
        }
      }
      return;
    }

    await this.handleCommand(buttonId, '', userPhone);
  }

  /**
   * Handle list selection (product details)
   */
  static async handleListSelection(listItemId: string, userPhone: string) {
    if (listItemId.startsWith('product_')) {
      const productId = parseInt(listItemId.replace('product_', ''), 10);

      // Check if user has a location set
      const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
      if (!customer || !customer.preferredLocationId) {
        await sendMessage(userPhone, "👋 Please provide your **6 digit code or location name** to check if we service your area before viewing product details.");
        return;
      }
      const product = await prisma.product.findUnique({
        where: { id: productId },
        include: { productStocks: true }
      });

      if (!product) {
        await sendMessage(userPhone, 'Product not found.');
        return;
      }

      // Automatically add 1 to cart
      const result = await this.addToCart(userPhone, productId, 1);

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

      session.setLastViewedProduct(userPhone, product.id);
      return;
    }
  }

  /**
   * Cart Management Logic
   */
  static async getOrCreateCart(userPhone: string) {
    let cart = await prisma.cart.findFirst({
      where: {
        userPhone,
        expiresAt: { gt: new Date() },
      },
      include: { cartItems: { include: { product: true } } },
    });

    if (!cart) {
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);
      cart = await prisma.cart.create({
        data: { userPhone, expiresAt },
        include: { cartItems: { include: { product: true } } },
      });
    }

    return cart;
  }

  static async handleClearCart(userPhone: string) {
    const result = await this.clearCart(userPhone);
    if (result.success) {
      await sendMessage(userPhone, '✅ Cart cleared successfully!');
      const buttons = createWelcomeButtons();
      await sendInteractiveButtons(userPhone, 'What would you like to do?', buttons);
    } else {
      await sendMessage(userPhone, '❌ Error clearing cart');
    }
  }

  static async addToCart(userPhone: string, productId: number, quantity: number) {
    const cart = await this.getOrCreateCart(userPhone);
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { productStocks: true },
    });

    if (!product) return { success: false, message: 'Product not found' };

    // Check total stock across all locations or customer location
    const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
    const locationId = customer?.preferredLocationId;
    if (!customer || !customer.preferredLocationId) {
      return { success: false, message: 'Please set your location first before adding items to cart.' };
    }

    const stockItem = product.productStocks.find((s: any) => s.locationId === locationId);

    // If no specific location stock entry, check total or assume 0 for now
    const available = stockItem ? stockItem.quantity : product.productStocks.reduce((a: any, b: any) => a + b.quantity, 0);

    if (available < quantity) {
      return { success: false, message: `Only ${available} units available in stock` };
    }

    const existingItem = await prisma.cartItem.findUnique({
      where: { cartId_productId: { cartId: cart.id, productId } },
    });

    if (existingItem) {
      const newQuantity = existingItem.quantity + quantity;
      if (available < newQuantity) {
        return { success: false, message: `Cannot add more. Only ${available - existingItem.quantity} more available` };
      }
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: newQuantity },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          quantity,
          priceAtAddition: product.basePrice,
        },
      });
    }

    return { success: true, product, quantity };
  }

  static async removeFromCart(userPhone: string, productId: number) {
    const cart = await this.getOrCreateCart(userPhone);
    await prisma.cartItem.deleteMany({
      where: { cartId: cart.id, productId },
    });
    return { success: true };
  }

  static async clearCart(userPhone: string) {
    const cart = await this.getOrCreateCart(userPhone);
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    return { success: true };
  }

  /**
   * UI Handlers
   */
  static async handleViewCart(userPhone: string) {
    const cart = await this.getOrCreateCart(userPhone);
    const message = formatCartMessage(cart);
    if (cart.cartItems.length > 0) {
      await sendInteractiveButtons(userPhone, message, createCartManagementButtons());
    } else {
      await sendInteractiveButtons(userPhone, message, createWelcomeButtons());
    }
  }

  static async handleBrowseProducts(userPhone: string) {
    const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
    if (!customer || !customer.preferredLocationId) {
      await sendMessage(userPhone, "👋 Please provide your **6 digit code or location name** to check if we service your area before browsing products.");
      return;
    }

    const products = await prisma.product.findMany({
      where: { status: 'ACTIVE' },
      include: { category: true, productStocks: true },
      take: 20,
    });

    if (products.length === 0) {
      await sendMessage(userPhone, 'No products available at the moment.');
      return;
    }

    const sections = createProductListSections(products);
    await sendInteractiveList(userPhone, '🛍️ Product Catalog', 'Browse our products', 'View Products', sections);
  }

  static async handleCheckout(userPhone: string) {
    const customer = await prisma.customer.findFirst({ where: { whatsappNo: userPhone } });
    if (!customer || !customer.preferredLocationId) {
      await sendMessage(userPhone, "👋 Please provide your **6 digit code or location name** to check if we service your area before checking out.");
      return;
    }

    const cart = await this.getOrCreateCart(userPhone);
    if (cart.cartItems.length === 0) {
      await sendMessage(userPhone, '❌ Your cart is empty.');
      return;
    }

    // Customer is already fetched above
    if (!customer) {
      await sendMessage(userPhone, "I don't have your delivery details yet. Please register on our website or provide your name and address here.");
      return;
    }

    try {
      const subtotal = cart.cartItems.reduce((acc: number, item: any) => acc + (item.priceAtAddition * item.quantity), 0);
      const totalWeight = 0; // Placeholder or calculate
      const deliveryFee = 3.50; // Use CompanySettings later

      // Create main project order
      const order = await prisma.order.create({
        data: {
          customerId: customer.id,
          locationId: customer.preferredLocationId,
          deliveryAddress: customer.address,
          customerName: customer.name,
          whatsappNo: userPhone,
          totalWeight,
          subtotal,
          deliveryFee,
          grandTotal: subtotal + deliveryFee,
          paymentMode: 'CASH', // Default
          state: 'CREATED',
          items: {
            create: cart.cartItems.map((item: any) => ({
              productId: item.productId,
              productName: item.product.name,
              quantity: item.quantity,
              unitPrice: item.priceAtAddition,
              subtotal: item.priceAtAddition * item.quantity,
            })),
          },
        },
      });

      await this.clearCart(userPhone);
      await sendMessage(userPhone, formatOrderConfirmation(order));
      await sendInteractiveButtons(userPhone, 'What would you like to do next?', createWelcomeButtons());
    } catch (error: any) {
      console.error('Checkout error:', error.message);
      await sendMessage(userPhone, '❌ Error processing your order. Please try again.');
    }
  }

  static async sendAddToCartResults(results: any[], userPhone: string) {
    const successes = results.filter(r => r.success);
    const fails = results.filter(r => !r.success);

    if (successes.length > 0) {
      let msg = '✅ Items added to cart!\n\n';
      successes.forEach(s => {
        const price = Number(s.product.basePrice || s.product.price || s.priceAtAddition || 0);
        const subtotal = (price * s.quantity).toFixed(2);
        msg += `• ${s.product.name} x${s.quantity} - $${subtotal}\n`;
        if (s.specialInstructions) {
          msg += `  📝 _Note: ${s.specialInstructions}_\n`;
        }
      });
      const cart = await this.getOrCreateCart(userPhone);
      const total = cart.cartItems.reduce((a: number, b: any) => a + (b.priceAtAddition * b.quantity), 0);
      msg += `\n━━━━━━━━━━━━━━━\n💰 Cart Total: $${total.toFixed(2)}`;
      await sendInteractiveButtons(userPhone, msg, createCartActionButtons());
    }

    if (fails.length > 0) {
      let errMsg = '❌ Could not add:\n\n';
      fails.forEach(f => {
        const name = f.product ? f.product.name : f.requestedProduct;
        errMsg += `• ${name}: ${f.message}\n`;
      });
      await sendMessage(userPhone, errMsg);
    }

    if (successes.length === 0 && fails.length === 0) {
      await sendMessage(userPhone, "I couldn't find any products in your message.");
    }
  }

  static async cleanupExpiredCarts() {
    try {
      await prisma.cart.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
    } catch (error: any) {
      console.error('Cleanup error:', error.message);
    }
  }
}
