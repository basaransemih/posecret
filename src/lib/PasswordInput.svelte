<script lang="ts">
	import { Eye, EyeOff, LockKeyhole } from '@lucide/svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	let { value = $bindable(''), ...attrs }: Omit<HTMLInputAttributes, 'value'> & { value: string } =
		$props();
	let visible = $state(false);
</script>

<div class="field">
	<LockKeyhole /><input
		{...attrs}
		class="password"
		bind:value
		type={visible ? 'text' : 'password'}
	/><button
		class="icon"
		type="button"
		disabled={attrs.disabled}
		aria-label={visible ? 'Parolayı gizle' : 'Parolayı göster'}
		onclick={() => (visible = !visible)}
	>
		{#if visible}<EyeOff />{:else}<Eye />{/if}
	</button>
</div>
