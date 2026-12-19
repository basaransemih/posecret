<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { X } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	let {
		title,
		children,
		close,
		busy = false,
		compact = false,
	}: {
		title: string;
		children: Snippet;
		close: () => void;
		busy?: boolean;
		compact?: boolean;
	} = $props();
</script>

<Dialog.Root
	open
	onOpenChange={(v) => {
		if (!v) close();
	}}
>
	<Dialog.Portal>
		<Dialog.Overlay class="shade" /><Dialog.Content
			class={compact ? 'modal compact' : 'modal'}
			escapeKeydownBehavior={busy ? 'ignore' : 'close'}
			interactOutsideBehavior={busy ? 'ignore' : 'close'}
			onOpenAutoFocus={(event) => {
				event.preventDefault();
				document.querySelector<HTMLElement>('.modal [data-initial]')?.focus();
			}}
		>
			<div class="row">
				<Dialog.Title class="modal-title">{title}</Dialog.Title><Dialog.Close
					class="icon"
					aria-label="Kapat"
					disabled={busy}
				>
					<X />
				</Dialog.Close>
			</div>
			{@render children()}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
