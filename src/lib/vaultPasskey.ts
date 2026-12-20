// Local WebAuthn PRF binding. The vault format and its cloud encryption stay unchanged.
const encoder = new TextEncoder();
const storageKey = (id: string) => 'posecret.quick.v1.' + id;
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
type Binding = { credential: number[]; salt: number[]; iv: number[]; wrapped: number[] };
export function hasBinding(id: string) {
	try {
		return !!localStorage.getItem(storageKey(id));
	} catch {
		return false;
	}
}
export function forgetBinding(id: string) {
	localStorage.removeItem(storageKey(id));
}
export function passkeyError(error: unknown) {
	if (error instanceof DOMException) {
		if (error.name === 'NotAllowedError' || error.name === 'AbortError')
			return 'Doğrulama iptal edildi veya zaman aşımına uğradı.';
		if (error.name === 'OperationError')
			return 'Kayıt çözülemedi. Parolanla açıp bu cihazdaki bağlantıyı yenile.';
	}
	return 'Bu işlem için PRF destekli bir geçiş anahtarı ve yerel depolama gerekiyor. Kasa parolanı kullanabilirsin.';
}

type Channel = {
	postMessage: (message: string) => void;
	onmessage: ((event: MessageEvent) => void) | null;
};
type NativeCredential = {
	rawId: string;
	clientExtensionResults?: { prf?: { enabled?: boolean; results?: { first: string } } };
};
const channel = () => (window as Window & { PosecretKeys?: Channel }).PosecretKeys;
function decode(value: string) {
	return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
}
function nativeCredential(action: 'create' | 'get', options: unknown, signal: AbortSignal) {
	return new Promise<NativeCredential>((resolve, reject) => {
		const bridge = channel()!;
		signal.throwIfAborted();
		function finish() {
			bridge.onmessage = null;
			clearTimeout(timer);
			signal.removeEventListener('abort', abort);
		}
		function abort() {
			finish();
			bridge.postMessage(JSON.stringify({ action: 'cancel' }));
			reject(new DOMException('Cancelled', 'AbortError'));
		}
		const timer = setTimeout(abort, 90000);
		signal.addEventListener('abort', abort, { once: true });
		bridge.onmessage = (e) => {
			finish();
			try {
				const response = JSON.parse(e.data);
				if (!response) throw new DOMException('Cancelled', 'NotAllowedError');
				if (!response.rawId) throw new Error();
				resolve(response);
			} catch (error) {
				reject(error);
			}
		};
		bridge.postMessage(
			JSON.stringify({ action, options }, (_, v) =>
				v instanceof Uint8Array
					? btoa(String.fromCharCode(...v))
							.replaceAll('+', '-')
							.replaceAll('/', '_')
							.replace(/=+$/, '')
					: v,
			),
		);
	});
}

async function wrappingKey(
	credential: Uint8Array<ArrayBuffer>,
	salt: Uint8Array<ArrayBuffer>,
	signal: AbortSignal,
) {
	const options: PublicKeyCredentialRequestOptions = {
		challenge: random(32),
		userVerification: 'required',
		timeout: 60000,
		allowCredentials: [{ type: 'public-key', id: credential }],
		extensions: { prf: { eval: { first: salt } } },
	};
	if (channel()) {
		const result = await nativeCredential('get', options, signal);
		const bytes = result.clientExtensionResults?.prf?.results?.first;
		if (!bytes) throw new Error();
		return crypto.subtle.importKey('raw', decode(bytes), 'AES-GCM', false, ['encrypt', 'decrypt']);
	}
	const assertion = await navigator.credentials.get({ signal, publicKey: options });
	if (!(assertion instanceof PublicKeyCredential)) throw new Error();
	const bytes = assertion.getClientExtensionResults().prf?.results?.first;
	if (!bytes) throw new Error();
	return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function createBinding(id: string, label: string, password: string, signal: AbortSignal) {
	const options: PublicKeyCredentialCreationOptions = {
		rp: { name: 'Posecret · Kasa' },
		user: { id: random(32), name: label + ' · Kasa', displayName: 'Posecret kasası' },
		challenge: random(32),
		pubKeyCredParams: [
			{ type: 'public-key', alg: -7 },
			{ type: 'public-key', alg: -257 },
		],
		authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
		timeout: 60000,
		extensions: { prf: {} },
	};
	let credential: Uint8Array<ArrayBuffer>;
	if (channel()) {
		const result = await nativeCredential('create', options, signal);
		if (!result.clientExtensionResults?.prf?.enabled) throw new Error();
		credential = decode(result.rawId);
	} else {
		const created = await navigator.credentials.create({ signal, publicKey: options });
		if (!(created instanceof PublicKeyCredential) || !created.getClientExtensionResults().prf?.enabled)
			throw new Error();
		credential = new Uint8Array(created.rawId);
	}
	const salt = random(32),
		iv = random(12);
	const key = await wrappingKey(credential, salt, signal);
	const wrapped = await crypto.subtle.encrypt(
		{ name: 'AES-GCM', iv, additionalData: encoder.encode(storageKey(id)) },
		key,
		encoder.encode(password),
	);
	signal.throwIfAborted();
	const binding: Binding = {
		credential: [...credential],
		salt: [...salt],
		iv: [...iv],
		wrapped: [...new Uint8Array(wrapped)],
	};
	localStorage.setItem(storageKey(id), JSON.stringify(binding));
}
export async function openBinding(id: string, signal: AbortSignal) {
	const binding: Binding = JSON.parse(localStorage.getItem(storageKey(id)) ?? 'null');
	const key = await wrappingKey(
		new Uint8Array(binding.credential),
		new Uint8Array(binding.salt),
		signal,
	);
	const clear = await crypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: new Uint8Array(binding.iv), additionalData: encoder.encode(storageKey(id)) },
		key,
		new Uint8Array(binding.wrapped),
	);
	signal.throwIfAborted();
	return new TextDecoder().decode(clear);
}
