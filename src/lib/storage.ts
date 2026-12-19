import { isEncryptedVault, type EncryptedVault } from './crypto';
import { getSupabaseClient } from './supabase';

const LEGACY_STORAGE_KEY = 'posecret.encrypted-vault.v1';
const VAULT_TABLE_SETUP_MESSAGE =
	"Supabase public.vaults tablosu bulunamadı. Supabase SQL Editor'da supabase/migrations/20261218000000_create_encrypted_vaults.sql migration'ını çalıştırın. Tablo zaten varsa schema cache'i NOTIFY pgrst, 'reload schema'; komutuyla yenileyin.";

function isVaultTableMissing(error: { code?: string; message: string }): boolean {
	return (
		error.code === 'PGRST205' ||
		error.message.toLocaleLowerCase().includes("could not find the table 'public.vaults' in the schema cache")
	);
}

export function readLegacyVault(): EncryptedVault | null {
	const serialized = localStorage.getItem(LEGACY_STORAGE_KEY);
	if (serialized === null) return null;

	let parsed: unknown;
	try {
		parsed = JSON.parse(serialized);
	} catch {
		throw new Error('Eski cihaz kasası geçerli JSON değil; veri korunarak aktarım durduruldu.');
	}
	if (!isEncryptedVault(parsed)) {
		throw new Error('Eski cihaz kasasının biçimi tanınmıyor; veri korunarak aktarım durduruldu.');
	}
	return parsed;
}

export function removeLegacyVault(): void {
	localStorage.removeItem(LEGACY_STORAGE_KEY);
}

export async function readVault(userId: string): Promise<EncryptedVault | null> {
	const { data, error } = await getSupabaseClient()
		.from('vaults')
		.select('encrypted_vault')
		.eq('user_id', userId)
		.maybeSingle();
	if (error) {
		throw new Error(
			isVaultTableMissing(error)
				? VAULT_TABLE_SETUP_MESSAGE
				: `Şifreli kasa buluttan alınamadı: ${error.message}`
		);
	}
	if (data === null) return null;
	if (!isEncryptedVault(data.encrypted_vault)) {
		throw new Error('Buluttaki şifreli kasa verisinin biçimi tanınmıyor.');
	}
	return data.encrypted_vault;
}

export async function writeVault(userId: string, envelope: EncryptedVault): Promise<void> {
	const { error } = await getSupabaseClient().from('vaults').upsert(
		{
			user_id: userId,
			encrypted_vault: envelope,
			updated_at: new Date().toISOString()
		},
		{ onConflict: 'user_id' }
	);
	if (error) {
		throw new Error(
			isVaultTableMissing(error)
				? VAULT_TABLE_SETUP_MESSAGE
				: `Şifreli kasa buluta kaydedilemedi: ${error.message}`
		);
	}
}
