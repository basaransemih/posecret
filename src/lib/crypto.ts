export const KDF_ITERATIONS = 600_000;
const KEY_LENGTH = 256;
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder('utf-8', { fatal: true });

export interface EncryptedVault {
	version: 1;
	kdf: 'PBKDF2-SHA256';
	iterations: number;
	salt: string;
	iv: string;
	ciphertext: string;
}

function bytesToBase64(bytes: Uint8Array): string {
	let binary = '';
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
	const binary = atob(value);
	return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function deriveKey(
	password: string,
	salt: Uint8Array<ArrayBuffer>,
	iterations: number
): Promise<CryptoKey> {
	const material = await crypto.subtle.importKey(
		'raw',
		ENCODER.encode(password),
		'PBKDF2',
		false,
		['deriveKey']
	);
	return crypto.subtle.deriveKey(
		{ name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
		material,
		{ name: 'AES-GCM', length: KEY_LENGTH },
		false,
		['encrypt', 'decrypt']
	);
}

export async function encryptVault(password: string, value: unknown): Promise<EncryptedVault> {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const key = await deriveKey(password, salt, KDF_ITERATIONS);
	const plaintext = ENCODER.encode(JSON.stringify(value));
	const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);

	return {
		version: 1,
		kdf: 'PBKDF2-SHA256',
		iterations: KDF_ITERATIONS,
		salt: bytesToBase64(salt),
		iv: bytesToBase64(iv),
		ciphertext: bytesToBase64(new Uint8Array(ciphertext))
	};
}

export async function decryptVault<T>(password: string, envelope: EncryptedVault): Promise<T> {
	const key = await deriveKey(
		password,
		base64ToBytes(envelope.salt),
		envelope.iterations
	);
	const plaintext = await crypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
		key,
		base64ToBytes(envelope.ciphertext)
	);
	return JSON.parse(DECODER.decode(plaintext)) as T;
}

export function isEncryptedVault(value: unknown): value is EncryptedVault {
	if (!value || typeof value !== 'object') return false;
	const candidate = value as Partial<EncryptedVault>;
	return (
		candidate.version === 1 &&
		candidate.kdf === 'PBKDF2-SHA256' &&
		Number.isSafeInteger(candidate.iterations) &&
		(candidate.iterations ?? 0) >= 100_000 &&
		(candidate.iterations ?? 0) <= 2_000_000 &&
		typeof candidate.salt === 'string' &&
		typeof candidate.iv === 'string' &&
		typeof candidate.ciphertext === 'string'
	);
}

export function generatePassword(
	length: number,
	options: { lowercase: boolean; uppercase: boolean; numbers: boolean; symbols: boolean }
): string {
	const groups = [
		options.lowercase ? 'abcdefghijkmnopqrstuvwxyz' : '',
		options.uppercase ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : '',
		options.numbers ? '23456789' : '',
		options.symbols ? '!@#$%&*+-=?_' : ''
	].filter(Boolean);

	if (groups.length === 0) throw new Error('En az bir karakter türü seçin.');
	if (!Number.isInteger(length) || length < groups.length || length > 128) {
		throw new Error(`Uzunluk ${groups.length} ile 128 arasında olmalıdır.`);
	}

	const alphabet = groups.join('');
	const randomIndex = (maximum: number): number => {
		const limit = Math.floor(256 / maximum) * maximum;
		const byte = new Uint8Array(1);
		do crypto.getRandomValues(byte);
		while (byte[0] >= limit);
		return byte[0] % maximum;
	};
	const result = groups.map((group) => group[randomIndex(group.length)]);
	while (result.length < length) result.push(alphabet[randomIndex(alphabet.length)]);

	for (let index = result.length - 1; index > 0; index -= 1) {
		const swapIndex = randomIndex(index + 1);
		[result[index], result[swapIndex]] = [result[swapIndex], result[index]];
	}
	return result.join('');
}
