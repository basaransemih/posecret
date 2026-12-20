import type { User } from '@supabase/supabase-js';
import { vault } from './vault.svelte';
import { getSupabaseClient } from './supabase';

class AuthStore {
	user = $state<User | null>(null);
	initialized = $state(false);
	configured = $state(false);
	busy = $state(false);
	error = $state<string | null>(null);
	notice = $state<string | null>(null);

	async initialize(): Promise<void> {
		try {
			const client = getSupabaseClient();
			this.configured = true;
			const { data, error } = await client.auth.getSession();
			if (error) throw error;
			this.user = data.session?.user ?? null;
			client.auth.onAuthStateChange((_event, session) => {
				this.user = session?.user ?? null;
				if (!session) vault.reset();
			});
		} catch (error) {
			this.error = error instanceof Error ? error.message : 'Supabase bağlantısı kurulamadı.';
		} finally {
			this.initialized = true;
		}
	}

	async signInWithPasskey() {
		this.busy = true;
		this.clearMessages();
		try {
			const { data, error } = await getSupabaseClient().auth.signInWithPasskey();
			if (error || !data?.user) throw error;
			this.user = data.user;
		} catch {
			this.error = 'Geçiş anahtarıyla oturum açılamadı. Tekrar dene veya hesap parolanı kullan.';
		} finally {
			this.busy = false;
		}
	}
	async signIn(email: string, password: string): Promise<void> {
		this.busy = true;
		this.error = null;
		this.notice = null;
		try {
			const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
			if (error) throw error;
			this.user = data.user;
		} catch (error) {
			this.error = error instanceof Error ? error.message : 'Hesaba giriş yapılamadı.';
		} finally {
			this.busy = false;
		}
	}

	async signUp(email: string, password: string): Promise<void> {
		this.busy = true;
		this.error = null;
		this.notice = null;
		try {
			const { data, error } = await getSupabaseClient().auth.signUp({ email, password });
			if (error) throw error;
			this.user = data.session?.user ?? null;
			if (!data.session) {
				this.notice = 'Hesabını etkinleştirmek için e-posta adresine gönderilen bağlantıyı aç.';
			}
		} catch (error) {
			this.error = error instanceof Error ? error.message : 'Hesap oluşturulamadı.';
		} finally {
			this.busy = false;
		}
	}

	async signOut(): Promise<void> {
		this.busy = true;
		this.error = null;
		try {
			const { error } = await getSupabaseClient().auth.signOut();
			if (error) throw error;
			this.user = null;
		} catch (error) {
			this.error = error instanceof Error ? error.message : 'Oturum kapatılamadı.';
		} finally {
			this.busy = false;
		}
	}

	clearMessages(): void {
		this.error = null;
		this.notice = null;
	}
}

export const auth = new AuthStore();
