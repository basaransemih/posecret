import { TOTP, URI } from 'otpauth';
export function authenticator(input: string) {
	const raw = input.trim();
	const otp = /^otpauth:\/\/totp\//i.test(raw)
		? URI.parse(raw)
		: new TOTP({ secret: raw.replace(/\s/g, '').toUpperCase() });
	if (
		!(otp instanceof TOTP) ||
		![6, 7, 8].includes(otp.digits) ||
		!Number.isInteger(otp.period) ||
		otp.period < 1 ||
		otp.period > 3600 ||
		!otp.secret.bytes.length
	)
		throw new Error('Geçersiz TOTP');
	otp.generate();
	return otp;
}
