<script lang="ts">
	import {
		Check,
		Copy,
		Eye,
		EyeOff,
		KeyRound,
		StickyNote,
		MoreHorizontal,
		Pencil,
		Trash2,
		ExternalLink,
	} from '@lucide/svelte';
	import {
		DropdownMenu,
		DropdownMenuContent,
		DropdownMenuItem,
		DropdownMenuTrigger,
	} from './components/ui/dropdown-menu';
	import type { VaultRecord } from './vault.svelte';
	import { onDestroy } from 'svelte';
	let {
		reused,
		record,
		edit,
		remove,
		notify,
		selectedTag = $bindable(),
	}: {
		reused: boolean;
		record: VaultRecord;
		edit: () => void;
		remove: () => void;
		notify: (s: string) => void;
		selectedTag: string;
	} = $props();
	let revealed = $state(false),
		copied = $state(false);
	let timer: ReturnType<typeof setTimeout>;
	onDestroy(() => clearTimeout(timer));
	async function copy(value: string) {
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
			notify('Kopyalandı');
			clearTimeout(timer);
			timer = setTimeout(() => (copied = false), 1800);
		} catch {
			notify('Kopyalama başarısız. Pano iznini kontrol et.');
		}
	}
	const link = $derived(safeExternalUrl(record.url));
	function safeExternalUrl(value: string): string | null {
		try {
			const parsed = new URL(value);
			return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
		} catch {
			return null;
		}
	}
</script>

<article class="panel record">
	<div class="record-head">
		<div class="tile" class:note={record.type === 'bookmark'}>
			{#if record.type === 'password'}<KeyRound />{:else}<StickyNote />{/if}
		</div>
		<div class="identity">
			<h3 title={record.title}>{record.title}</h3>
			<p>{record.type === 'password' ? record.username || 'Parola' : 'Gizli not'}</p>
		</div>
		<DropdownMenu>
			<DropdownMenuTrigger class="icon" aria-label={record.title + ' seçenekleri'}>
				<MoreHorizontal />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem onSelect={edit}><Pencil />Düzenle</DropdownMenuItem><DropdownMenuItem
					variant="destructive"
					onSelect={remove}
				>
					<Trash2 />Sil
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	</div>
	{#if record.type === 'password'}
		{@const value = record.password}
		<div class="secret">
			<code>{revealed ? value || '—' : '••••••••••••'}</code>
			<button
				class="icon"
				aria-label={revealed ? 'Parolayı gizle' : 'Parolayı göster'}
				onclick={() => (revealed = !revealed)}
			>
				{#if revealed}<EyeOff />{:else}<Eye />{/if}
			</button>
			<button class="icon" aria-label="Parolayı kopyala" onclick={() => copy(value)} disabled={!value}>
				{#if copied}<Check class="success" />{:else}<Copy />{/if}
			</button>
		</div>
	{/if}
	{#if reused}<p class="reuse">Bu parola başka bir kayıtta da kullanılıyor.</p>{/if}
	{#if record.notes}<p class="notes">{record.notes}</p>{/if}
	{#if link}<a href={link} rel="noopener noreferrer" target="_blank">
			<ExternalLink /><span>{link.replace(/^https?:\/\//, '')}</span>
		</a>{/if}
	<footer class="row">
		<div class="chips">
			{#each record.tags as tag}<button
					aria-pressed={selectedTag === tag}
					onclick={() => (selectedTag = selectedTag === tag ? '' : tag)}
				>
					{tag}
				</button>{/each}
		</div>
		<time title="Son güncelleme" datetime={record.updatedAt}>
			{new Date(record.updatedAt).toLocaleDateString('tr-TR', {
				day: 'numeric',
				month: 'short',
				year: 'numeric',
			})}
		</time>
	</footer>
</article>
