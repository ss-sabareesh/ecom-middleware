import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
// import * as CryptoJS from 'crypto-js';

@Injectable()
export class CryptoHelpers {

    constructor(
        private config: ConfigService,
    ) {}

    async encrypt(plainData: any, ifSalting: boolean = true):Promise<string> {
        const encryptionKey = this.config.get('JWT_SECRET');
        const algorithm = 'aes-256-cbc'; // AES with CBC mode
    
        // Generate random salt and IV
        let salt: Buffer;
        let iv: Buffer;

        if (ifSalting) {
            salt = crypto.randomBytes(16);
            iv = crypto.randomBytes(16);
        } else {
            salt = Buffer.from(String(this.config.get('NODE_ENV')).padEnd(16, '0'), 'utf-8');
            iv = Buffer.from(String(this.config.get('BC_STORE_HASH')).padEnd(16, '0'), 'utf-8');
        }

        const key = crypto.pbkdf2Sync(encryptionKey, salt, 1000, 32, 'sha256');

        // Encrypt the data
        const cipher = crypto.createCipheriv(algorithm, key, iv);
        let encrypted = cipher.update(plainData, 'utf8', 'base64');
        encrypted += cipher.final('base64');
    
        // Return the salt (if used), IV, and encrypted data as base64-encoded string
        const result = `${salt.toString('base64')}:${iv.toString('base64')}:${encrypted}`
    
        return encodeURIComponent(result); // URL encode the final result
    }

    async decrypt(encryptedData: string):Promise<string> {
        const encryptionKey = this.config.get('JWT_SECRET');
        const algorithm = 'aes-256-cbc'; // AES with CBC mode

        // URL decode the encrypted data
        const decodedData = decodeURIComponent(encryptedData);

        // Split the result into salt, iv, and encrypted data
        const [saltBase64, ivBase64, encrypted] = decodedData.split(':');
    
        // Convert the base64 values back to buffers
        const salt = Buffer.from(saltBase64, 'base64');
        const iv = Buffer.from(ivBase64, 'base64');
    
        // Generate the encryption key using the same salt and secret
        const key = crypto.pbkdf2Sync(encryptionKey, salt, 1000, 32, 'sha256');
    
        // Decrypt the data
        const decipher = crypto.createDecipheriv(algorithm, key, iv);
        let decrypted = decipher.update(encrypted, 'base64', 'utf8');
        decrypted += decipher.final('utf8');
    
        return decrypted; // Return the decrypted data
    }

    async generateRandomString(length: number, prefix: string = ''): Promise<string> {
        //ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789
        const possibleChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    
        // Ensure total length does not exceed 20
        length = Math.min(Math.max(length, 1), 20);
    
        if (length < prefix.length) {
            throw new Error(`Length must be at least ${prefix.length} to accommodate the prefix.`);
        }
    
        const bytes = crypto.randomBytes(20); // Generate more than needed for flexibility
    
        // Get a unique hash to ensure lifetime uniqueness
        const uniqueHash = this.getHashedTimestamp();
    
        // Calculate available space after prefix and unique hash
        const remainingLength = length - prefix.length - uniqueHash.length;
    
        // Ensure we do not exceed available space
        const adjustedHash = remainingLength < 0 ? '' : uniqueHash.substring(0, Math.min(remainingLength, uniqueHash.length));
        const finalRemainingLength = length - prefix.length - adjustedHash.length;
    
        // Generate the random part within allowed space
        let randomString = '';
        for (let i = 0; i < finalRemainingLength; i++) {
            randomString += possibleChars.charAt(bytes[i] % possibleChars.length);
        }
    
        // Final string: Prefix (if provided) + Random characters + Adjusted Unique Hash
        return `${prefix}${randomString}${adjustedHash.toUpperCase()}`;
    }
    

    // Hash the current timestamp to mimic DateTime hash code in C#
    private getHashedTimestamp(): string {
        const timestamp = Date.now().toString();
        const hash = crypto.createHash('sha256').update(timestamp).digest('hex');
        return hash.substring(0, 4); // Take first 4 hex characters
    }    

    async uniqueMrn(length:number, prefix?:string){
        return await this.generateRandomString(length, prefix);
    }
}