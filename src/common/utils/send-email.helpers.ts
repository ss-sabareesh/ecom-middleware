import { readFileSync } from 'fs';
import * as path from 'path';

export function loadTemplateHtml(templateKey: string): string {
  const fileMap = {
    'new-order': 'newOrder.html',
    'order-updated': 'orderUpdate.html',
    'abandoned-cart': 'abandonedCart.html',
    'review-ratings': 'reviewAndRating.html',
    'order-pickup-updated': 'pickupInfoUpdated.html'
  };

  const file = fileMap[templateKey];
  const filePath = path.resolve(
    process.cwd(),
    `assets/email/templates/${file}`,
  );
  return readFileSync(filePath, 'utf-8');
}

export function getLocaleFromOrderNotes(customerMessage: string): string {
  try {
    const parsed = JSON.parse(customerMessage);
    return parsed?.locale || 'en';
  } catch {
    return 'en';
  }
}

export function getDomainFromOrderNotes(customerMessage: string): string {
  try {
    const parsed = JSON.parse(customerMessage);
    return parsed?.customerType === 'pax'
      ? process.env.PAX_HOME_PAGE_URL || ''
      : process.env.DUKKAN_HOME_PAGE_URL || '';
  } catch {
    return process.env.DUKKAN_HOME_PAGE_URL || '';
  }
}