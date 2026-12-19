<script lang="ts">
	import { Dices, ChevronDown, KeyRound, StickyNote } from '@lucide/svelte';
	import { authenticator } from './totp';
	import Modal from './Modal.svelte';
	import PasswordInput from './PasswordInput.svelte';
	import { Button } from './components/ui/button';
	import { generatePassword } from './crypto';
	import type { BookmarkRecord, PasswordRecord, VaultRecord } from './vault.svelte';

	let {
		record = null,
		onSave,
		onCancel,
	}: {
		record?: VaultRecord | null;
		onSave: (value: VaultRecord) => Promise<void>;
		onCancel: () => void;
	} = $props();

	let type = $state<'password' | 'bookmark'>('password');
	let folder = $state(''),
		favorite = $state(false),
		totp = $state('');
	let title = $state('');
	let username = $state('');
	let password = $state('');
	let url = $state('');
	let notes = $state('');
	let tags = $state('');

	let length = $state(20);
	let includeLowercase = $state(true);
	let includeUppercase = $state(true);
	let includeNumbers = $state(true);
	let includeSymbols = $state(true);
	let saving = $state(false);
	let error = $state<string | null>(null);

	$effect(() => {
		type = record?.type ?? 'password';
		folder = record?.folder ?? '';
		favorite = record?.favorite ?? false;
		totp = record?.type === 'password' ? (record.totp ?? '') : '';
		title = record?.title ?? '';
		username = record?.type === 'password' ? record.username : '';
		password = record?.type === 'password' ? record.password : '';
		url = record?.url ?? '';
		notes = record?.notes ?? '';
		tags = record?.tags.join(', ') ?? '';
	});

	const strength = $derived.by(() => {
		if (!password) return 0;
		let score = 0;
		if (password.length >= 12) score += 1;
		if (password.length >= 16) score += 1;
		if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
		if (/\d/.test(password)) score += 1;
		if (/[^A-Za-z0-9]/.test(password)) score += 1;
		return password.length < 8 ? 1 : Math.max(1, Math.min(4, score - 1));
	});

	const strengthLabel = $derived(['', 'Zayıf', 'Orta', 'Güçlü', 'Çok güçlü'][strength]);

	function createPassword(): void {
		try {
			password = generatePassword(length, {
				lowercase: includeLowercase,
				uppercase: includeUppercase,
				numbers: includeNumbers,
				symbols: includeSymbols,
			});
			error = null;
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Parola oluşturulamadı.';
		}
	}

	async function submit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!title.trim()) {
			error = 'Başlık gerekli.';
			return;
		}
		if (type === 'password' && totp.trim()) {
			try {
				authenticator(totp);
			} catch {
				error = 'Geçerli bir Base32 anahtarı veya TOTP bağlantısı gir.';
				return;
			}
		}
		saving = true;
		error = null;
		const base = {
			folder: folder.trim(),
			favorite,
			id: record?.id ?? crypto.randomUUID(),
			title: title.trim(),
			tags: [
				...new Set(
					tags
						.split(',')
						.map((tag) => tag.trim())
						.filter(Boolean),
				),
			],
			createdAt: record?.createdAt ?? new Date().toISOString(),
			updatedAt: new Date().toISOString(),
			url: url.trim(),
			notes,
		};
		try {
			if (type === 'password') {
				const value: PasswordRecord = {
					...base,
					totp: totp.trim(),
					type: 'password',
					username: username.trim(),
					password,
				};
				await onSave(value);
			} else {
				const value: BookmarkRecord = { ...base, type: 'bookmark' };
				await onSave(value);
			}
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Kayıt kaydedilemedi.';
		} finally {
			saving = false;
		}
	}
</script>

<Modal title={record ? 'Kaydı düzenle' : 'Yeni kayıt'} close={onCancel} busy={saving}>
	<form onsubmit={submit}>
		<div class="segments">
			<button type="button" aria-pressed={type === 'password'} onclick={() => (type = 'password')}>
				<KeyRound />Parola
			</button>
			<button type="button" aria-pressed={type === 'bookmark'} onclick={() => (type = 'bookmark')}>
				<StickyNote />Gizli not
			</button>
		</div>
		<label>
			Başlık<input
				data-initial
				bind:value={title}
				required
				maxlength="120"
				placeholder="Örn. E-posta hesabım"
			/>
		</label>
		{#if type === 'password'}
			<label>
				Kullanıcı adı veya e-posta<input
					bind:value={username}
					autocomplete="off"
					placeholder="sen@ornek.com"
				/>
			</label>
			<div>
				<label for="secret">Parola</label><PasswordInput
					id="secret"
					bind:value={password}
					autocomplete="new-password"
					placeholder="Parolanı gir"
				/>
				{#if password}<div class="meter" aria-live="polite">
						{#each [1, 2, 3, 4] as n}<i class:filled={strength >= n} class:strong={strength >= 3}
							></i>{/each}{strengthLabel}
					</div>{/if}
				<details>
					<summary><Dices />Parola oluşturucu<ChevronDown /></summary>
					<div class="options">
						<label class="length">
							Uzunluk<input type="range" min="4" max="128" bind:value={length} /><output>
								{length}
							</output>
						</label>
						<label><input type="checkbox" bind:checked={includeLowercase} />Küçük harf</label>
						<label><input type="checkbox" bind:checked={includeUppercase} />Büyük harf</label>
						<label><input type="checkbox" bind:checked={includeNumbers} />Rakam</label>
						<label><input type="checkbox" bind:checked={includeSymbols} />Sembol</label>
						<Button variant="outline" onclick={createPassword}><Dices />Parola oluştur</Button>
					</div>
				</details>
			</div>
		{/if}
		{#if type === 'password'}
			<details>
				<summary>Doğrulama kodu {totp ? '· Etkin' : ''}</summary>
				<label for="totp">TOTP gizli anahtarı</label><PasswordInput
					id="totp"
					bind:value={totp}
					autocomplete="off"
					placeholder="Base32 veya otpauth://totp/"
				/>
				<p class="fine">Parola ve kod anahtarı aynı kasada saklanır.</p>
			</details>
			{#if record?.type === 'password' && record.history?.length}
				<details>
					<summary>Parola geçmişi ({record.history.length})</summary>
					{#each record.history as entry, i}
						<div class="history">
							<label for={'old' + i}>
								{new Date(entry.date).toLocaleDateString('tr-TR')}
							</label><PasswordInput id={'old' + i} value={entry.value} readonly autocomplete="off" />
							<Button variant="link" onclick={() => (password = entry.value)}>Bu parolayı kullan</Button>
						</div>
					{/each}
				</details>
			{/if}
		{/if}
		<label>
			Klasör<input bind:value={folder} maxlength="64" list="folders" placeholder="Örn. İş" />
		</label>
		<label class="checkline"><input type="checkbox" bind:checked={favorite} />Favorilere ekle</label>
		<label>Web sitesi<input bind:value={url} type="url" placeholder="https://" /></label>
		<label>
			{type === 'bookmark' ? 'Gizli not' : 'Notlar'}<textarea
				bind:value={notes}
				rows={type === 'bookmark' ? 5 : 2}
				placeholder="Notunu buraya yaz"></textarea>
		</label>
		<label>Etiketler<input bind:value={tags} placeholder="Virgülle ayır, örn. iş, kişisel" /></label>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		<div class="actions">
			<Button variant="outline" disabled={saving} onclick={onCancel}>Vazgeç</Button><Button
				type="submit"
				disabled={saving}
				aria-busy={saving}
			>
				{saving ? 'Kaydediliyor…' : 'Kaydet'}
			</Button>
		</div>
	</form>
</Modal>
