/**
 * Simple in-memory session to track last viewed products per user.
 * This helps handle messages like "Add 3" when a user is looking at product details.
 */
class SessionManager {
    // Map of userPhone -> productId
    private lastViewedProduct = new Map<string, number>();
    // Map of userPhone -> pending quantity
    private pendingQuantity = new Map<string, number>();
    // Map of userPhone -> current intent/state
    private userIntent = new Map<string, string>();

    setLastViewedProduct(userPhone: string, productId: number) {
        this.lastViewedProduct.set(userPhone, productId);
    }

    getLastViewedProduct(userPhone: string): number | undefined {
        return this.lastViewedProduct.get(userPhone);
    }

    setPendingQuantity(userPhone: string, quantity: number) {
        this.pendingQuantity.set(userPhone, quantity);
    }

    getPendingQuantity(userPhone: string): number | undefined {
        return this.pendingQuantity.get(userPhone);
    }

    clearPendingQuantity(userPhone: string) {
        this.pendingQuantity.delete(userPhone);
    }

    setUserIntent(userPhone: string, intent: string) {
        this.userIntent.set(userPhone, intent);
    }

    getUserIntent(userPhone: string): string | undefined {
        return this.userIntent.get(userPhone);
    }

    clearUserIntent(userPhone: string) {
        this.userIntent.delete(userPhone);
    }

    reset(userPhone: string) {
        this.lastViewedProduct.delete(userPhone);
        this.pendingQuantity.delete(userPhone);
        this.userIntent.delete(userPhone);
    }
}

export const session = new SessionManager();
