<script lang="ts">
	import { authenticator } from './totp';
	import { Copy, Timer } from '@lucide/svelte';
	let { secret, copy }: { secret: string; copy: (value: string) => Promise<void> } = $props();
	let now = $state(Date.now()),
		visible = $state(false);
	const otp = $derived.by(() => {
		try {
			return authenticator(secret);
		} catch {
			return null;
		}
	});
	$effect(() => {
		if (!visible) return;
		now = Date.now();
		const timer = setInterval(() => (now = Date.now()), 500);
		return () => clearInterval(timer);
	});
</script>

{#if otp}
	{@const generator = otp}
	<div class="row code">
		<button type="button" aria-pressed={visible} onclick={() => (visible = !visible)}>
			<Timer />{#if visible}<code>{generator.generate({ timestamp: now })}</code> · {generator.period -
					(Math.floor(now / 1000) % generator.period)} sn{:else}Doğrulama kodu{/if}
		</button><button class="icon" aria-label="Kodu kopyala" onclick={() => copy(generator.generate())}>
			<Copy />
		</button>
	</div>
{:else}<p class="error">Kod anahtarını kontrol et.</p>{/if}
