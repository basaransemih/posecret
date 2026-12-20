import { decryptVault, encryptVault, isEncryptedVault, type EncryptedVault } from './crypto';
import { readLegacyVault, readVault, removeLegacyVault, writeVault } from './storage';

export interface RecordBase {
	favorite?: boolean;
	folder?: string;
	deletedAt?: string;

	id: string;
	type: 'password' | 'bookmark';
	title: string;
	tags: string[];
	createdAt: string;
	updatedAt: string;
}

export interface PasswordRecord extends RecordBase {
	totp?: string;
	history?: { value: string; date: string }[];
	type: 'password';
	username: string;
	password: string;
	url: string;
	notes: string;
}

export interface BookmarkRecord extends RecordBase {
	type: 'bookmark';
	url: string;
	notes: string;
}

export type VaultRecord = PasswordRecord | BookmarkRecord;

function isVaultRecord(value: unknown): value is VaultRecord {
	if (!value || typeof value !== 'object') return false;
	const record = value as Partial<VaultRecord>;
	return (
		(record.favorite === undefined || typeof record.favorite === 'boolean') &&
		(record.folder === undefined || typeof record.folder === 'string') &&
		(record.deletedAt === undefined || typeof record.deletedAt === 'string') &&
		(record.type !== 'password' ||
			((record.totp === undefined || typeof record.totp === 'string') &&
				(record.history === undefined ||
					(Array.isArray(record.history) &&
						record.history.every(
							(entry) => entry && typeof entry.value === 'string' && typeof entry.date === 'string',
						))))) &&
		typeof record.id === 'string' &&
		(record.type === 'password' || record.type === 'bookmark') &&
		typeof record.title === 'string' &&
		Array.isArray(record.tags) &&
		record.tags.every((tag) => typeof tag === 'string') &&
		typeof record.createdAt === 'string' &&
		typeof record.updatedAt === 'string' &&
		typeof record.url === 'string' &&
		typeof record.notes === 'string' &&
		(record.type !== 'password' ||
			(typeof record.username === 'string' && typeof record.password === 'string'))
	);
}

function validRecords(value: unknown): value is VaultRecord[] {
	return Array.isArray(value) && value.every(isVaultRecord);
}

class VaultStore {
	records = $state<VaultRecord[]>([]);
	locked = $state(true);
	hasVault = $state(false);
	legacyAvailable = $state(false);
	initialized = $state(false);
	busy = $state(false);
	error = $state<string | null>(null);
	private keyPassword: string | null = null;
	private envelope: EncryptedVault | null = null;
	private ownerId: string | null = null;

	async initialize(userId: string): Promise<void> {
		this.initialized = false;
		this.error = null;
		this.ownerId = userId;
		try {
			this.envelope = await readVault(userId);
			this.legacyAvailable = this.envelope === null && readLegacyVault() !== null;
			this.hasVault = this.envelope !== null || this.legacyAvailable;
		} catch (error) {
			this.error = error instanceof Error ? error.message : 'Kasa verisi okunamadı.';
			this.hasVault = true;
		} finally {
			this.initialized = true;
		}
	}

	async create(password: string, userId: string): Promise<void> {
		this.ensurePassword(password);
		const epoch = this.epoch;
		this.busy = true;
		this.error = null;
		try {
			const envelope = await encryptVault(password, []);
			await writeVault(userId, envelope);
			if (epoch !== this.epoch) {
				if (this.ownerId === userId) this.hasVault = true;
				return;
			}
			this.ownerId = userId;
			this.envelope = envelope;
			this.keyPassword = password;
			this.records = [];
			this.hasVault = true;
			this.locked = false;
		} catch (error) {
			this.error = error instanceof Error ? error.message : 'Kasa oluşturulamadı.';
			throw error;
		} finally {
			this.busy = false;
		}
	}

	async unlock(password: string): Promise<void> {
		if (!this.ownerId) throw new Error('Önce kullanıcı hesabına giriş yapın.');
		const epoch = this.epoch;
		this.busy = true;
		this.error = null;
		try {
			let envelope = await readVault(this.ownerId);
			let migratingLegacy = false;
			if (!envelope) {
				envelope = readLegacyVault();
				migratingLegacy = envelope !== null;
			}
			if (!envelope) throw new Error('Bu hesap için açılacak kasa bulunamadı.');
			const records: unknown = await decryptVault(password, envelope);
			if (!validRecords(records)) throw new Error('Çözülen kasa kayıt biçimi geçersiz.');
			if (epoch !== this.epoch) return;
			if (migratingLegacy) {
				await writeVault(this.ownerId, envelope);
				removeLegacyVault();
				this.legacyAvailable = false;
			}
			if (epoch !== this.epoch) return;
			this.records = records;
			this.envelope = envelope;
			this.keyPassword = password;
			this.hasVault = true;
			this.locked = false;
		} catch (error) {
			this.records = [];
			this.keyPassword = null;
			const missingVault =
				error instanceof Error && error.message === 'Bu hesap için açılacak kasa bulunamadı.';
			if (missingVault) this.hasVault = false;
			const message =
				error instanceof Error &&
				(error.message.startsWith('Şifreli kasa buluttan alınamadı:') ||
					error.message.startsWith('Şifreli kasa buluta kaydedilemedi:') ||
					error.message.startsWith('Eski cihaz kasası') ||
					error.message.startsWith('Eski cihaz kasasının'))
					? error.message
					: missingVault
						? 'Bu hesapta kayıtlı kasa bulunamadı. Yeni bir kasa oluşturmak için aşağıdan devam edebilirsin.'
						: 'Kasa parolası yanlış veya kasa verisi bozuk.';
			this.error = message;
			throw new Error(message, { cause: error });
		} finally {
			this.busy = false;
		}
	}

	matchesPassword(value: string) {
		return !this.locked && this.keyPassword === value;
	}
	lock(): void {
		this.epoch++;
		this.records = [];
		this.keyPassword = null;
		this.locked = true;
		this.error = null;
	}

	async saveRecord(record: VaultRecord): Promise<void> {
		const now = new Date().toISOString();
		const existing = this.records.find((item) => item.id === record.id);
		const nextRecord = { ...record, updatedAt: now };
		if (existing?.type === 'password' && nextRecord.type === 'password') {
			const history = existing.history ?? [];
			nextRecord.history =
				existing.password && existing.password !== nextRecord.password
					? [{ value: existing.password, date: now }, ...history].slice(0, 5)
					: history;
		}
		if (!existing) nextRecord.createdAt = now;
		const nextRecords = existing
			? this.records.map((item) => (item.id === record.id ? nextRecord : item))
			: [nextRecord, ...this.records];
		await this.persist(nextRecords);
	}

	async deleteRecord(id: string): Promise<void> {
		const item = this.records.find((r) => r.id === id);
		if (!item) return;
		if (item.deletedAt) await this.persist(this.records.filter((r) => r.id !== id));
		else await this.saveRecord({ ...item, deletedAt: new Date().toISOString() });
	}

	async exportEncrypted(): Promise<EncryptedVault> {
		if (this.keyPassword === null) throw new Error('Önce kasanın kilidini açın.');
		const envelope = await encryptVault(this.keyPassword, this.records);
		return envelope;
	}

	async importEncrypted(value: unknown): Promise<void> {
		if (this.keyPassword === null) throw new Error('Önce kasanın kilidini açın.');
		if (!isEncryptedVault(value)) throw new Error('Dosya geçerli bir Posecret şifreli kasası değil.');
		const epoch = this.epoch;
		const records: unknown = await decryptVault(this.keyPassword, value);
		if (epoch !== this.epoch) throw new Error('Kasa kilitlendi.');
		if (!validRecords(records)) throw new Error('İçe aktarılan kasanın kayıt biçimi geçersiz.');
		await this.persist(records);
		this.error = null;
	}

	clearError(): void {
		this.error = null;
	}

	reset(): void {
		this.lock();
		this.ownerId = null;
		this.envelope = null;
		this.hasVault = false;
		this.legacyAvailable = false;
		this.initialized = false;
	}

	private epoch = 0;
	private writing = false;
	private async persist(records: VaultRecord[]): Promise<void> {
		if (this.keyPassword === null) throw new Error('Kasa kilitli; değişiklik kaydedilemedi.');
		if (this.writing) throw new Error('Önceki işlem sürüyor.');
		this.writing = true;
		const owner = this.ownerId,
			epoch = this.epoch;
		try {
			const envelope = await encryptVault(this.keyPassword, records);
			if (!this.keyPassword || owner !== this.ownerId || epoch !== this.epoch)
				throw new Error('Kasa kilitlendi.');
			if (!this.ownerId) throw new Error('Önce kullanıcı hesabına giriş yapın.');
			await writeVault(this.ownerId, envelope);
			if (this.locked || owner !== this.ownerId || epoch !== this.epoch) return;
			this.records = records;
			this.envelope = envelope;
		} finally {
			this.writing = false;
		}
	}

	private ensurePassword(password: string): void {
		if (password.length < 12) throw new Error('Ana parola en az 12 karakter olmalıdır.');
	}
}

export const vault = new VaultStore();
