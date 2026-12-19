import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
	const url = import.meta.env.PUBLIC_SUPABASE_URL;
	const anonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

	if (!url || !anonKey) {
		throw new Error('Supabase ayarları eksik. .env dosyasına PUBLIC_SUPABASE_URL ve PUBLIC_SUPABASE_ANON_KEY ekleyin.');
	}

	client ??= createClient(url, anonKey, {
		auth: {
			autoRefreshToken: true,
			detectSessionInUrl: true,
			persistSession: true
		}
	});

	return client;
}
