import * as fuzz from 'fuzzball';

const quantityWords: Record<string, number> = {
  'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
  'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
};

export function extractQuantity(text: string): number {
  const patterns = [
    /(\d+)\s*(quantity|qty|pcs?|pieces?|units?)/i,
    /x\s*(\d+)/i,
    /(\d+)\s*x/i,
    /(\d+)\s+(?:of|pieces|units)/i,
    /^(\d+)$/,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      return parseInt(match[1], 10);
    }
  }

  const lowerText = text.toLowerCase();
  for (const [word, value] of Object.entries(quantityWords)) {
    if (lowerText.includes(word)) {
      return value;
    }
  }

  return 1;
}

export function parseProductAndQuantity(text: string): { product: string; quantity: number } {
  text = text.trim().toLowerCase();

  const parts = text.split(',').map(part => part.trim());

  if (parts.length >= 2) {
    const productName = parts[0].trim();
    const quantityPart = parts.slice(1).join(' ').trim();
    const quantity = extractQuantity(quantityPart);
    return { product: productName, quantity };
  }

  const quantityMatch = text.match(/(\d+)\s*(quantity|qty|pcs?|pieces?|units?|x)/i);
  if (quantityMatch) {
    const quantity = parseInt(quantityMatch[1], 10);
    const productName = text.replace(quantityMatch[0], '').trim();
    return { product: productName, quantity };
  }

  const addMatch = text.match(/^add\s+(\d+)\s+(.+)/i);
  if (addMatch) {
    return { product: addMatch[2].trim(), quantity: parseInt(addMatch[1], 10) };
  }

  // Handle "add [qty]" strictly
  const addJustQtyMatch = text.match(/^add\s+(\d+)$/i);
  if (addJustQtyMatch) {
    return { product: "", quantity: parseInt(addJustQtyMatch[1], 10) };
  }

  const reverseMatch = text.match(/^(.+?)\s+(\d+)$/);
  if (reverseMatch) {
    const productName = reverseMatch[1].trim();
    if (productName !== 'add') {
      return { product: productName, quantity: parseInt(reverseMatch[2], 10) };
    }
  }

  // Handle plain number as quantity for last viewed product
  const plainNumberMatch = text.match(/^(\d+)$/);
  if (plainNumberMatch) {
    const qty = parseInt(plainNumberMatch[0], 10);
    // Only treat as quantity if it's not a common pincode (usually 6 digits)
    if (qty > 0 && qty < 100000) {
      return { product: "", quantity: qty };
    }
  }

  return { product: text.trim(), quantity: 1 };
}

export function parseMultipleItems(text: string): { product: string; quantity: number }[] {
  const items: { product: string; quantity: number }[] = [];

  const andSplit = text.split(/\s+and\s+/i);

  for (const part of andSplit) {
    const commaSplit = part.split(',');

    for (const item of commaSplit) {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        const parsed = parseProductAndQuantity(trimmed);
        if (parsed.product || parsed.quantity > 0) {
          items.push(parsed);
        }
      }
    }
  }

  return items.length > 0 ? items : [parseProductAndQuantity(text)];
}

export function findBestProductMatch(searchTerm: string, products: any[], threshold = 90): any | null {
  const matches = findProductMatches(searchTerm, products, threshold);
  return matches.length > 0 ? matches[0].product : null;
}

export function findProductMatches(searchTerm: string, products: any[], threshold = 60): { product: any, score: number }[] {
  if (!products || products.length === 0) {
    return [];
  }

  const matches: { product: any, score: number }[] = [];
  searchTerm = searchTerm.toLowerCase().trim();
  
  if (!searchTerm) {
    return [];
  }

  for (const product of products) {
    const nameLower = product.name.toLowerCase();
    
    // Calculate various scores and take the best
    const ratio = fuzz.ratio(searchTerm, nameLower);
    const tokenSetRatio = fuzz.token_set_ratio(searchTerm, nameLower);
    const partialRatio = fuzz.partial_ratio(searchTerm, nameLower);
    
    let bestScore = Math.max(ratio, tokenSetRatio, partialRatio);

    if (product.aliases && Array.isArray(product.aliases)) {
      for (const alias of product.aliases) {
        const aliasLower = alias.toLowerCase();
        const aRatio = fuzz.ratio(searchTerm, aliasLower);
        const aTokenSet = fuzz.token_set_ratio(searchTerm, aliasLower);
        const aPartial = fuzz.partial_ratio(searchTerm, aliasLower);
        
        const aliasScore = Math.max(aRatio, aTokenSet, aPartial);
        if (aliasScore > bestScore) bestScore = aliasScore;
      }
    }

    // Keyword inclusion fallback for very short terms
    if (bestScore < 60 && (nameLower.includes(searchTerm) || searchTerm.includes(nameLower))) {
      bestScore = 60;
    }

    if (bestScore >= threshold) {
      matches.push({ product, score: bestScore });
    }
  }

  return matches.sort((a, b) => b.score - a.score);
}

export function isCommand(text: string): string | null {
  const commands = [
    'show cart', 'view cart', 'my cart', 'cart',
    'remove', 'delete',
    'clear cart', 'empty cart', 'clear all',
    'clear chat', 'clear session', 'reset',
    'checkout', 'place order', 'confirm order', 'order',
    'view order', 'my order', 'order status',
    'help', 'commands',
    'products', 'catalog', 'shop', 'browse',
    'location', 'change location', 'update location', 'pincode',
    'start', 'hi', 'hello', 'hey',
  ];

  const lowerText = text.toLowerCase().trim();

  for (const cmd of commands) {
    if (lowerText === cmd || lowerText.startsWith(cmd + ' ')) {
      return cmd;
    }
  }

  return null;
}

export function extractRemoveProduct(text: string): string | null {
  const removePatterns = [
    /remove\s+(.+)/i,
    /delete\s+(.+)/i,
  ];

  for (const pattern of removePatterns) {
    const match = text.match(pattern);
    if (match) {
      return match[1].trim();
    }
  }

  return null;
}
