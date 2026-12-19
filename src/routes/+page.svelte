<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Star,
		Fingerprint,
		Folder,
		ArrowDownToLine,
		ArrowUpFromLine,
		ArrowRight,
		ChevronRight,
		ChevronsUpDown,
		KeyRound,
		LockKeyhole,
		LogOut,
		Moon,
		Plus,
		Search,
		ShieldCheck,
		StickyNote,
		Sun,
		X,
		Menu,
		Layers,
		Mail,
		Tags,
		Vault,
		Clock3,
		Trash2,
	} from '@lucide/svelte';
	import { Dialog } from 'bits-ui';
	import Brand from '#lib/Brand.svelte';
	import VaultArt from '#lib/VaultArt.svelte';
	import Modal from '#lib/Modal.svelte';
	import RecordCard from '#lib/RecordCard.svelte';
	import PasswordInput from '#lib/PasswordInput.svelte';
	import { mode, toggleMode } from 'mode-watcher';
	import RecordEditor from '#lib/RecordEditor.svelte';
	import { auth } from '#lib/auth.svelte.ts';
	import { vault, type VaultRecord } from '#lib/vault.svelte.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import {
		DropdownMenu,
		DropdownMenuContent,
		DropdownMenuItem,
		DropdownMenuTrigger,
	} from '#lib/components/ui/dropdown-menu/index.ts';

	let masterPassword = $state('');
	let confirmation = $state('');
	let accountEmail = $state('');
	let accountPassword = $state('');
	let accountMode = $state<'signin' | 'signup'>('signin');
	const lockOptions = [1, 3, 5, 10, 15];
	let minutes = $state(5);
	let query = $state('');
	let selectedType = $state<'all' | 'password' | 'bookmark'>('all');
	let selectedTag = $state('');
	let showEditor = $state(false);
	let editingRecord = $state<VaultRecord | null>(null);
	let drawer = $state(false);
	let pending = $state<VaultRecord | null>(null);
	type Section = 'all' | 'favorites' | 'trash' | 'security' | 'folder';
	let section = $state<Section>('all'),
		folder = $state(''),
		risk = $state('all');
	const active = $derived(vault.records.filter((r) => !r.deletedAt)),
		trash = $derived(vault.records.filter((r) => r.deletedAt));
	const favorites = $derived(active.filter((r) => r.favorite)),
		folders = $derived([...new Set(active.map((r) => r.folder).filter((x): x is string => !!x))].sort());
	const short = $derived(active.filter((r) => r.type === 'password' && r.password.length < 12));
	const reused = $derived(active.filter((r) => r.type === 'password' && repeated.has(r.password)));
	const missing = $derived(active.filter((r) => r.type === 'password' && !r.totp));
	const checks = $derived([
		{ id: 'short', label: '12 karakterden kısa', rows: short },
		{ id: 'reused', label: 'Tekrarlanan parolalar', rows: reused },
		{ id: 'missing', label: 'TOTP kaydı yok', rows: missing },
	]);
	const sections = $derived([
		{ id: 'favorites', name: 'Favoriler', icon: Star, count: favorites.length },
		{ id: 'security', name: 'Güvenlik merkezi', icon: ShieldCheck, count: null },
		{ id: 'trash', name: 'Çöp kutusu', icon: Trash2, count: trash.length },
	] as const);
	const heading = $derived(
		section === 'folder' ? folder : (sections.find((x) => x.id === section)?.name ?? 'Kasam'),
	);
	const scoped = $derived(
		section === 'trash'
			? trash
			: section === 'favorites'
				? favorites
				: section === 'folder'
					? active.filter((r) => r.folder === folder)
					: section === 'security'
						? (checks.find((c) => c.id === risk)?.rows ?? active.filter((r) => r.type === 'password'))
						: active,
	);
	function navigate(next: Section, name = '') {
		section = next;
		folder = name;
		risk = 'all';
		drawer = false;
		selectedTag = '';
		query = '';
		selectedType = 'all';
	}
	async function update(record: VaultRecord) {
		try {
			await vault.saveRecord(record);
			notify(section === 'trash' ? 'Kayıt geri yüklendi' : 'Kayıt güncellendi');
		} catch {
			notify('Değişiklik kaydedilemedi');
		}
	}
	type Bridge = { postMessage: (s: string) => void; onmessage: (e: MessageEvent) => void };
	let native = $state<Bridge>(),
		enroll = $state(false),
		enabled = $state(false),
		targetApp = $state(''),
		supported = $state(false);
	function send(action: string, password = '') {
		native?.postMessage(JSON.stringify({ action, id: auth.user?.id, password }));
	}
	$effect(() => {
		if (auth.user && native && vault.locked) {
			enabled = false;
			enroll = false;
			send('status');
		}
	});
	function fillRecord(r: VaultRecord) {
		if (r.type === 'password' && !r.deletedAt && targetApp)
			native?.postMessage(
				JSON.stringify({ action: 'fill', username: r.username, password: r.password }),
			);
	}
	let deleting = $state(false);
	let deletionError = $state('');
	$effect(() => {
		if (vault.locked || !auth.user) {
			section = 'all';
			folder = '';
			risk = 'all';
			showEditor = false;
			editingRecord = null;
			pending = null;
			drawer = false;
			query = '';
			selectedTag = '';
			selectedType = 'all';
		}
	});
	$effect(() => {
		if (selectedTag && !tags.includes(selectedTag)) selectedTag = '';
	});
	let toast = $state('');
	let queryInput = $state<HTMLInputElement>();
	let fileInput = $state<HTMLInputElement>();
	let toastTimer: ReturnType<typeof setTimeout>;
	let refreshIdleTimer = () => {};

	const tags = $derived([...new Set(vault.records.flatMap((record) => record.tags))].sort());
	const passwordCount = $derived(active.filter((record) => record.type === 'password').length);
	const bookmarkCount = $derived(active.filter((record) => record.type === 'bookmark').length);
	const repeated = $derived.by(() => {
		const seen = new Set<string>(),
			duplicates = new Set<string>();
		for (const item of active) {
			if (item.type !== 'password' || !item.password) continue;
			if (seen.has(item.password)) duplicates.add(item.password);
			seen.add(item.password);
		}
		return duplicates;
	});
	const filteredRecords = $derived.by(() => {
		const search = query.trim().toLocaleLowerCase();
		return scoped.filter((record) => {
			const matchesType = selectedType === 'all' || record.type === selectedType;
			const matchesTag = !selectedTag || record.tags.includes(selectedTag);
			const matchesQuery =
				!search ||
				[
					record.title,
					record.url,
					record.notes,
					...record.tags,
					...(record.type === 'password' ? [record.username] : []),
				]
					.join(' ')
					.toLocaleLowerCase()
					.includes(search);
			return matchesType && matchesTag && matchesQuery;
		});
	});

	onMount(() => {
		void (async () => {
			await auth.initialize();
			if (auth.user) await vault.initialize(auth.user.id);
		})();
		if ('PosecretNative' in window) {
			native = window.PosecretNative as Bridge;
			native.onmessage = async (e) => {
				const msg = JSON.parse(e.data);
				if (msg.action === 'target') {
					targetApp = msg.target;
					return;
				}
				if (msg.id !== auth.user?.id) return;
				if (msg.action === 'password' && vault.locked && !vault.busy && !document.hidden) {
					try {
						await vault.unlock(msg.password);
						refreshIdleTimer();
					} catch {
						if (vault.error?.includes('parolası yanlış')) send('disable');
					}
				} else if (msg.action === 'status') {
					enabled = msg.enabled;
					supported = msg.supported;
				} else if (msg.action === 'error') notify('Biyometrik işlem tamamlanamadı');
			};
			send('target');
		}
		const saved = Number(localStorage.getItem('posecret.idleMinutes'));
		if (lockOptions.includes(saved)) minutes = saved;
		const backgroundLock = () => {
			vault.lock();
			masterPassword = '';
			confirmation = '';
			accountPassword = '';
		};
		window.addEventListener('posecret-background', backgroundLock);
		let timer: ReturnType<typeof setTimeout>;
		const resetIdleTimer = () => {
			clearTimeout(timer);
			if (!vault.locked) timer = setTimeout(() => vault.lock(), minutes * 60 * 1000);
		};
		refreshIdleTimer = resetIdleTimer;
		const activityEvents = ['pointerdown', 'keydown', 'touchstart'];
		for (const event of activityEvents)
			window.addEventListener(event, resetIdleTimer, { passive: true });
		const handleShortcuts = (event: KeyboardEvent) => {
			if (
				!showEditor &&
				!pending &&
				!drawer &&
				event.key === '/' &&
				!event.ctrlKey &&
				!event.metaKey &&
				!event.altKey
			) {
				const target = event.target as HTMLElement | null;
				if (target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? ''))
					return;
				event.preventDefault();
				queryInput?.focus();
			}
		};
		window.addEventListener('keydown', handleShortcuts);
		return () => {
			clearTimeout(timer);
			window.removeEventListener('posecret-background', backgroundLock);
			clearTimeout(toastTimer);
			for (const event of activityEvents) window.removeEventListener(event, resetIdleTimer);
			window.removeEventListener('keydown', handleShortcuts);
		};
	});

	function notify(message: string): void {
		toast = message;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = ''), 1800);
	}

	async function unlock(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		try {
			await vault.unlock(masterPassword);
			if (vault.locked) return;
			if (enroll && masterPassword) send('enable', masterPassword);
			masterPassword = '';
			refreshIdleTimer();
			notify('Kasan açıldı');
		} catch {
			masterPassword = '';
		}
	}

	async function createVault(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		vault.clearError();
		if (!auth.user) {
			vault.error = 'Önce kullanıcı hesabına giriş yapın.';
			return;
		}
		if (masterPassword !== confirmation) {
			vault.error = 'Kasa parolası eşleşmiyor.';
			return;
		}
		try {
			await vault.create(masterPassword, auth.user.id);
			if (vault.locked) return;
			masterPassword = '';
			confirmation = '';
			refreshIdleTimer();
			notify('Güvenli kasan oluşturuldu');
		} catch (error) {
			vault.error = error instanceof Error ? error.message : 'Kasa oluşturulamadı.';
		}
	}

	async function submitAccount(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (accountMode === 'signup') {
			await auth.signUp(accountEmail.trim(), accountPassword);
		} else {
			await auth.signIn(accountEmail.trim(), accountPassword);
		}
		accountPassword = '';
		if (auth.user) await vault.initialize(auth.user.id);
	}

	function switchAccountMode(): void {
		accountMode = accountMode === 'signin' ? 'signup' : 'signin';
		accountPassword = '';
		auth.clearMessages();
	}

	async function signOut(): Promise<void> {
		if (native) send('disable');
		await auth.signOut();
		if (auth.error) {
			notify('Oturum kapatılamadı');
			return;
		}
		if (!auth.user) {
			vault.reset();
			masterPassword = '';
			confirmation = '';
		}
	}

	function openNewRecord(): void {
		editingRecord = null;
		showEditor = true;
	}

	async function saveRecord(record: VaultRecord): Promise<void> {
		const updated = !!editingRecord;
		await vault.saveRecord(record);
		if (!updated) navigate('all');
		showEditor = false;
		editingRecord = null;
		notify(updated ? 'Kayıt güncellendi' : 'Kayıt oluşturuldu');
	}

	async function deleteRecord(record: VaultRecord): Promise<void> {
		deleting = true;
		deletionError = '';
		try {
			await vault.deleteRecord(record.id);
			pending = null;
			notify(record.deletedAt ? 'Kayıt kalıcı olarak silindi' : 'Çöp kutusuna taşındı');
		} catch {
			deletionError = 'Kayıt silinemedi. Bağlantını kontrol edip tekrar dene.';
		} finally {
			deleting = false;
		}
	}
	async function exportVault(): Promise<void> {
		try {
			const envelope = await vault.exportEncrypted();
			if ('PosecretExport' in window) {
				(window.PosecretExport as { postMessage: (s: string) => void }).postMessage(
					JSON.stringify(envelope),
				);
				return;
			}
			const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' });
			const url = URL.createObjectURL(blob);
			const link = document.createElement('a');
			link.href = url;
			link.download = `posecret-${new Date().toISOString().slice(0, 10)}.json`;
			link.click();
			URL.revokeObjectURL(url);
			notify('Şifreli yedek indirildi');
		} catch (error) {
			notify('Dışa aktarma başarısız');
		}
	}

	async function importVault(event: Event): Promise<void> {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		if (
			!window.confirm('Bu işlem mevcut kasandaki kayıtların yerine yedeği yükler. Devam edilsin mi?')
		) {
			input.value = '';
			return;
		}
		try {
			const value: unknown = JSON.parse(await file.text());
			await vault.importEncrypted(value);
			notify('Şifreli yedek geri yüklendi');
		} catch (error) {
			notify('Yedek içe aktarılamadı');
		} finally {
			input.value = '';
		}
	}

	const groups = $derived([
		{
			id: 'all',
			name: 'Tüm kayıtlar',
			label: 'Toplam kayıt',
			icon: Layers,
			count: active.length,
		},
		{ id: 'password', name: 'Parolalar', label: 'Parolalar', icon: KeyRound, count: passwordCount },
		{
			id: 'bookmark',
			name: 'Gizli notlar',
			label: 'Gizli notlar',
			icon: StickyNote,
			count: bookmarkCount,
		},
	] as const);
	const signup = $derived(accountMode === 'signup');
	const message = $derived(auth.user ? vault.error : auth.error);
	function displayError(s: string) {
		if (/invalid login credentials/i.test(s)) return 'E-posta adresi veya hesap parolası yanlış.';
		if (/email not confirmed/i.test(s)) return 'Önce e-posta adresini doğrula.';
		if (/fetch|network|bağlantı/i.test(s))
			return 'Bağlantı kurulamadı. İnternet bağlantını kontrol edip tekrar dene.';
		return s;
	}
</script>

<svelte:head><title>Posecret — Kişisel kasa</title></svelte:head>
{#snippet theme()}
	<button
		class="icon theme-switch"
		onclick={toggleMode}
		aria-label={mode.current === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
	>
		{#if mode.current === 'dark'}<Sun />{:else}<Moon />{/if}
	</button>
{/snippet}
{#snippet sidebar(mobile = false)}
	<aside>
		<div class="row">
			<Brand />{#if mobile}<Dialog.Close class="icon" aria-label="Menüyü kapat"><X /></Dialog.Close>{/if}
		</div>
		<nav aria-label="Kayıt türleri">
			{#each groups as group}
				<button
					aria-pressed={section === 'all' && selectedType === group.id}
					onclick={() => {
						navigate('all');
						selectedType = group.id;
						drawer = false;
					}}
				>
					<group.icon />{group.name}<span>{group.count}</span>
				</button>
			{/each}
			{#each sections as entry}<button
					aria-pressed={section === entry.id}
					onclick={() => navigate(entry.id)}
				>
					<entry.icon />{entry.name}{#if entry.count !== null}<span>{entry.count}</span>{/if}
				</button>{/each}
			{#if folders.length}<details>
					<summary><Folder />Klasörler ({folders.length})</summary>
					{#each folders as name}<button
							class="folder-nav"
							aria-pressed={section === 'folder' && folder === name}
							onclick={() => navigate('folder', name)}
						>
							{name}
						</button>{/each}
				</details>{/if}
			{#if native && !targetApp}<button onclick={() => send('settings')}>
					<KeyRound />Otomatik doldurma
				</button>{/if}
		</nav>
		<div class="protection"><ShieldCheck />Cihazda şifreleme</div>
		<div class="timeout">
			<Clock3 />Otomatik kilit<select
				aria-label="Otomatik kilit süresi"
				value={minutes}
				onchange={(e) => {
					minutes = Number(e.currentTarget.value);
					refreshIdleTimer();
					localStorage.setItem('posecret.idleMinutes', String(minutes));
				}}
			>
				{#each lockOptions as n}<option value={n}>{n} dk</option>{/each}
			</select>
		</div>
		<DropdownMenu>
			<DropdownMenuTrigger class="account" aria-label="Hesap seçenekleri">
				<span class="avatar">{auth.user?.email?.slice(0, 1).toLocaleUpperCase('tr') || 'P'}</span><span
					class="identity"
				>
					Hesabım<small>{auth.user?.email}</small>
				</span><ChevronsUpDown />
			</DropdownMenuTrigger>
			<DropdownMenuContent side="top" align="start">
				<DropdownMenuItem onSelect={exportVault}><ArrowDownToLine />Dışa aktar</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => fileInput?.click()}>
					<ArrowUpFromLine />İçe aktar
				</DropdownMenuItem>
				<DropdownMenuItem disabled={auth.busy} onSelect={signOut}>
					<LogOut />Oturumu kapat
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	</aside>
{/snippet}
{#if !auth.initialized || (auth.user && !vault.initialized)}
	<main class="boot" role="status">
		<Brand />
		<div></div>
		Kasan hazırlanıyor…
	</main>
{:else if !auth.configured || !auth.user || vault.locked}
	<main class="auth">
		<section class="hero">
			<Brand /><VaultArt />
			<div class="pitch">
				<h2>Tek kasa.<br />Tam kontrol.</h2>
				<p>Parolaların ve gizli notların cihazında şifrelenir. Kasanın anahtarı yalnızca sende.</p>
			</div>
		</section>
		<section class="form-area">
			<div class="auth-bar"><Brand />{@render theme()}</div>
			<div class="auth-body">
				{#if !auth.configured}
					<h1>Kurulum gerekiyor</h1>
					<p>{auth.error}</p>
				{:else}
					{@const busy = auth.user ? vault.busy : auth.busy}
					<h1>
						{auth.user
							? vault.hasVault
								? 'Kasanı aç'
								: 'Kasanı oluştur'
							: signup
								? 'Hesabını oluştur'
								: 'Tekrar hoş geldin'}
					</h1>
					<p>
						{auth.user
							? vault.hasVault
								? 'Kayıtlarına erişmek için kasa parolanı gir.'
								: 'Hesap parolandan farklı bir kasa parolası seç.'
							: signup
								? 'Kişisel kasan için yeni bir hesap oluştur.'
								: 'Şifreli kasana erişmek için hesabına giriş yap.'}
					</p>
					{#if vault.legacyAvailable}<p class="notice">
							Bu cihazdaki eski kasa, doğru kasa parolasıyla açıldığında hesabına şifreli olarak
							aktarılacak.
						</p>{/if}
					<form onsubmit={auth.user ? (vault.hasVault ? unlock : createVault) : submitAccount}>
						{#if !auth.user}
							<div>
								<label for="email">E-posta</label>
								<div class="field">
									<Mail /><input
										id="email"
										type="email"
										autocomplete="email"
										placeholder="sen@ornek.com"
										required
										bind:value={accountEmail}
										disabled={busy}
									/>
								</div>
							</div>
							<div>
								<label for="account-password">Hesap parolası</label>
								{#key accountMode}<PasswordInput
										id="account-password"
										bind:value={accountPassword}
										autocomplete={signup ? 'new-password' : 'current-password'}
										placeholder={signup ? 'En az 8 karakter' : 'Hesap parolanı gir'}
										minlength={signup ? 8 : undefined}
										required
										disabled={busy}
									/>{/key}
							</div>
						{:else}
							<div>
								<label for="master">Kasa parolası</label><PasswordInput
									id="master"
									bind:value={masterPassword}
									autocomplete={vault.hasVault ? 'current-password' : 'new-password'}
									placeholder={vault.hasVault ? 'Kasa parolanı gir' : 'En az 12 karakter'}
									minlength={12}
									required
									disabled={busy}
								/>
							</div>
							{#if !vault.hasVault}<div>
									<label for="confirm">Kasa parolasını doğrula</label><PasswordInput
										id="confirm"
										bind:value={confirmation}
										autocomplete="new-password"
										placeholder="Kasa parolanı tekrar gir"
										minlength={12}
										required
										disabled={busy}
									/>
								</div>{/if}
						{/if}
						{#if message}<p role="alert" class="error">{displayError(message)}</p>{/if}
						{#if auth.notice}<p role="status" class="notice">{auth.notice}</p>{/if}
						<Button size="lg" type="submit" disabled={busy} aria-busy={busy}>
							{busy
								? 'İşleniyor…'
								: auth.user
									? vault.hasVault
										? 'Kasayı aç'
										: 'Kasayı oluştur'
									: signup
										? 'Hesap oluştur'
										: 'Giriş yap'}<ArrowRight />
						</Button>
					</form>
					{#if auth.user && vault.hasVault && supported}
						{#if enabled}<Button
								class="bio"
								variant="outline"
								disabled={busy}
								onclick={() => send('unlock')}
							>
								<Fingerprint />Biyometriyle aç
							</Button><Button variant="link" onclick={() => send('disable')}>Biyometriyi kapat</Button>
						{:else}<label class="checkline">
								<input type="checkbox" bind:checked={enroll} />Bu cihazda biyometrik kilidi etkinleştir
							</label>{/if}
					{/if}
					<div class="switch">
						{#if auth.user}{auth.user.email}
							<Button variant="link" disabled={busy || auth.busy} onclick={signOut}>
								Oturumu kapat
							</Button>{:else}{signup ? 'Zaten hesabın var mı?' : 'Hesabın yok mu?'}
							<Button variant="link" disabled={busy} onclick={switchAccountMode}>
								{signup ? 'Giriş yap' : 'Hesap oluştur'}
							</Button>{/if}
					</div>
					<div class="hint">
						<ShieldCheck />{auth.user
							? 'Kasa parolan cihazında kalır ve sunucuya gönderilmez. Unutursan kayıtlarına erişemezsin.'
							: 'Hesap parolanla oturum açarsın. Kasanın kilidini ayrı bir kasa parolasıyla açarsın.'}
					</div>
				{/if}
			</div>
		</section>
	</main>
{:else}
	<div class="desktop-nav">{@render sidebar()}</div>
	<div class="workspace">
		<header>
			<div class="row">
				<Dialog.Root bind:open={drawer}>
					<Dialog.Trigger class="icon mobile" aria-label="Menüyü aç">
						<Menu />
					</Dialog.Trigger><Dialog.Portal>
						<Dialog.Overlay class="shade" /><Dialog.Content class="drawer">
							<Dialog.Title class="sr-only">Menü</Dialog.Title>{@render sidebar(true)}
						</Dialog.Content>
					</Dialog.Portal>
				</Dialog.Root>
				<div class="crumb">
					<Vault />
					{heading}
					<ChevronRight />{groups.find((g) => g.id === selectedType)?.name}
				</div>
				<div class="mobile"><Brand /></div>
				<div class="tools">
					<span class="success"><ShieldCheck />Uçtan uca şifreli</span>{@render theme()}<Button
						variant="outline"
						aria-label="Kasayı kilitle"
						onclick={() => vault.lock()}
					>
						<LockKeyhole /><span>Kilitle</span>
					</Button>
				</div>
			</div>
		</header>
		<main class="dashboard">
			<div class="row intro">
				<div>
					<h1>{heading}</h1>
					<p>
						{section === 'trash'
							? 'Kayıtlar kalıcı olarak silene kadar burada kalır.'
							: section === 'security'
								? 'İncelemek istediğin grubu seç. TOTP bilgisi yalnızca kasadaki kayıtlara dayanır.'
								: 'Parolalarını ve gizli bilgilerini tek bir yerde yönet.'}
					</p>
				</div>
				<Button onclick={openNewRecord}><Plus />Yeni kayıt</Button>
			</div>
			<datalist id="folders">
				{#each folders as name}<option value={name}></option>{/each}
			</datalist>
			{#if targetApp}<p class="notice">Otomatik doldurma isteği · {targetApp}</p>{/if}
			{#if section === 'security'}
				<section class="stats">
					{#each checks as check}<button
							class="panel stat"
							aria-pressed={risk === check.id}
							onclick={() => (risk = risk === check.id ? 'all' : check.id)}
						>
							<div>
								<p>{check.label}</p>
								<strong>{check.rows.length}</strong>
							</div>
						</button>{/each}
				</section>
			{:else if section === 'all'}<section class="stats" aria-label="Kasa özeti">
					{#each groups as group}<div class="panel stat">
							<div class="tile" class:note={group.id === 'bookmark'} class:total={group.id === 'all'}>
								<group.icon />
							</div>
							<div>
								<p>{group.label}</p>
								<strong>{group.count}</strong>
							</div>
						</div>{/each}
				</section>
			{:else}<div class="section-gap"></div>{/if}
			{#if scoped.length}
				<section class="toolbar" aria-label="Arama ve filtreler">
					<div class="field search-field">
						<Search /><input
							bind:this={queryInput}
							bind:value={query}
							placeholder="Kayıtlarında ara..."
							aria-label="Kayıtlarında ara"
							aria-keyshortcuts="/"
						/>
						{#if query}<button
								class="icon"
								aria-label="Aramayı temizle"
								onclick={() => {
									query = '';
									queryInput?.focus();
								}}
							>
								<X />
							</button>{:else}<kbd>/</kbd>{/if}
					</div>
					<div class="segments">
						{#each groups as group}<button
								aria-pressed={selectedType === group.id}
								onclick={() => (selectedType = group.id)}
							>
								{group.id === 'all' ? 'Tümü' : group.name}
							</button>{/each}
					</div>
					{#if tags.length}<div class="tag-select">
							<Tags /><select bind:value={selectedTag} aria-label="Etiketler">
								<option value="">Etiketler</option>{#each tags as tag}<option value={tag}>
										{tag}
									</option>{/each}
							</select>
						</div>{/if}
				</section>
			{/if}
			{#if !scoped.length && section !== 'all'}<section class="panel empty">
					<h2>Bu bölümde kayıt yok</h2>
					<Button variant="outline" onclick={() => navigate('all')}>Tüm kayıtlar</Button>
				</section>{:else if !active.length}
				<section class="panel empty">
					<div class="tile"><Vault /></div>
					<h2>İlk kaydını ekle</h2>
					<p>Parolalarını ve gizli notlarını kasanda saklamaya başla.</p>
					<Button onclick={openNewRecord}><Plus />Yeni kayıt oluştur</Button>
				</section>
			{:else if !filteredRecords.length}
				<section class="panel empty">
					<Search />
					<h2>Sonuç bulunamadı</h2>
					<p>Farklı bir arama veya filtre dene.</p>
					<Button
						variant="outline"
						onclick={() => {
							query = '';
							selectedTag = '';
							selectedType = 'all';
						}}
					>
						Filtreleri temizle
					</Button>
				</section>
			{:else}
				<section class="records" aria-label="Kasa kayıtları">
					{#each filteredRecords as record (record.id)}
						<RecordCard
							{update}
							fill={targetApp ? () => fillRecord(record) : undefined}
							reused={record.type === 'password' && repeated.has(record.password)}
							{record}
							bind:selectedTag
							{notify}
							edit={() => {
								editingRecord = record;
								showEditor = true;
							}}
							remove={() => {
								deletionError = '';
								pending = record;
							}}
						/>
					{/each}
				</section>
			{/if}
			<input
				hidden
				bind:this={fileInput}
				type="file"
				accept="application/json,.json"
				onchange={importVault}
			/>
		</main>
	</div>
	{#if showEditor}<RecordEditor
			record={editingRecord}
			onSave={saveRecord}
			onCancel={() => {
				showEditor = false;
				editingRecord = null;
			}}
		/>{/if}
	{#if pending}
		{@const target = pending}
		<Modal
			title={target.deletedAt ? 'Kalıcı olarak silinsin mi?' : 'Çöpe taşınsın mı?'}
			compact
			busy={deleting}
			close={() => (pending = null)}
		>
			<p>
				“{target.title}” {target.deletedAt
					? 'kalıcı olarak silinecek. Bu işlemi geri alamazsın.'
					: 'çöpe taşınacak. Daha sonra geri yükleyebilirsin.'}
			</p>
			{#if deletionError}<p class="error" role="alert">{deletionError}</p>{/if}
			<div class="actions">
				<Button data-initial variant="outline" disabled={deleting} onclick={() => (pending = null)}>
					Vazgeç
				</Button><Button
					variant="destructive"
					disabled={deleting}
					aria-busy={deleting}
					onclick={() => deleteRecord(target)}
				>
					<Trash2 />{deleting ? 'İşleniyor…' : target.deletedAt ? 'Kalıcı sil' : 'Çöpe taşı'}
				</Button>
			</div>
		</Modal>
	{/if}
{/if}
{#if toast}<div class="toast" role="status">{toast}</div>{/if}
