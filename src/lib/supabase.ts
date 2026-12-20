import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
	const url = import.meta.env.PUBLIC_SUPABASE_URL;
	const anonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

	if (!url || !anonKey) {
		throw new Error(
			'Supabase ayarları eksik. .env dosyasına PUBLIC_SUPABASE_URL ve PUBLIC_SUPABASE_ANON_KEY ekleyin.',
		);
	}

	client ??= createClient(url, anonKey, {
		auth: {
			experimental: { passkey: true },
			autoRefreshToken: true,
			detectSessionInUrl: true,
			persistSession: true,
		},
	});

	return client;
}

export async function accountPasskeysAvailable() {
	try {
		const response = await fetch(import.meta.env.PUBLIC_SUPABASE_URL + '/auth/v1/settings', {
			headers: { apikey: import.meta.env.PUBLIC_SUPABASE_ANON_KEY },
			signal: AbortSignal.timeout(6000),
		});
		return response.ok && (await response.json()).passkeys_enabled === true;
	} catch {
		return false;
	}
}
