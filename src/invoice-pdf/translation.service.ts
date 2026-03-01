import { Injectable, Logger } from '@nestjs/common';
import * as path from 'path';
import { readFileSync } from 'fs';

@Injectable()
export class TranslationService {
  private translations: { [key: string]: any } = {};
  private readonly logger = new Logger(TranslationService.name);

  constructor() {
    this.loadTranslations();
  }

  private loadTranslations() {
    try {
      const languages = ['en', 'ar'];
      languages.forEach(lang => {
        const filePath = path.resolve(__dirname, `./translations/${lang}/invoice.json`);
        this.translations[lang] = JSON.parse(readFileSync(filePath, 'utf-8'));
      });
    } catch (error) {
      this.logger.error(`Failed to load translations: ${error.message}`);
      throw error;
    }
  }

  getTranslation(key: string, language: 'en' | 'ar'): string {
    try {
      const keys = key.split('.');
      let translation = this.translations[language];

      for (const k of keys) {
        translation = translation?.[k];
        if (!translation) break;
      }

      if (!translation) {
        this.logger.warn(`Missing translation for key: ${key} in ${language}`);
        return this.translations['en'][key] || key;
      }

      return translation;
    } catch (error) {
      this.logger.error(`Error getting translation for key ${key}: ${error.message}`);
      return key;
    }
  }

  getAllTranslations(language: 'en' | 'ar'): Record<string, any> {
    return this.translations[language] || this.translations['en'];
  }
} 