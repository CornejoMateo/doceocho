import '@testing-library/jest-dom';

// Skip browser-only setup in node environment (API route tests)
if (typeof window !== 'undefined') {
	const localStorageMock = (() => {
		let store: Record<string, string> = {};
		return {
			getItem: (key: string) => store[key] || null,
			setItem: (key: string, value: string) => {
				store[key] = value.toString();
			},
			clear: () => {
				store = {};
			},
			removeItem: (key: string) => {
				delete store[key];
			},
		};
	})();

	Object.defineProperty(window, 'localStorage', {
		value: localStorageMock,
	});

	// Radix UI Select relies on pointer capture APIs that are not implemented by jsdom.
	if (!Element.prototype.hasPointerCapture) {
		Element.prototype.hasPointerCapture = () => false;
	}

	if (!Element.prototype.setPointerCapture) {
		Element.prototype.setPointerCapture = () => {};
	}

	if (!Element.prototype.releasePointerCapture) {
		Element.prototype.releasePointerCapture = () => {};
	}

	if (!Element.prototype.scrollIntoView) {
		Element.prototype.scrollIntoView = () => {};
	}

	// The PDF viewer measures its container with ResizeObserver, which jsdom lacks.
	if (!globalThis.ResizeObserver) {
		globalThis.ResizeObserver = class {
			observe() {}
			unobserve() {}
			disconnect() {}
		} as unknown as typeof ResizeObserver;
	}

	// jsPDF (used for PDF generation) needs TextEncoder/TextDecoder, which jsdom doesn't expose.
	if (!globalThis.TextEncoder) {
		const { TextEncoder, TextDecoder } = require('util');
		globalThis.TextEncoder = TextEncoder;
		globalThis.TextDecoder = TextDecoder;
	}
}

process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-key';

// Silencia todos los logs y errores de consola durante los tests (son ruido, no afectan resultados)
console.log = () => {};
console.error = () => {};

// Component tests render without a session. When a test mocks the logged-in user, edit permissions
// follow that user's role (and customization) with the real rules; without one, everything is editable.
jest.mock('@/hooks/permissions/use-can-edit', () => ({
	useCanEdit: () => {
		let user: { role?: string; views?: string[]; edits?: string[] } | undefined;
		try {
			user = require('@/components/provider/auth-provider').useAuth?.()?.user;
		} catch {
			return () => true;
		}
		if (!user?.role) return () => true;

		const { resolveViews } = jest.requireActual('@/helpers/permissions/views');
		const { resolveEdits, canEdit } = jest.requireActual('@/helpers/permissions/edits');
		const views = user.views ?? resolveViews(user.role, null);
		const edits = user.edits ?? resolveEdits(user.role, null);

		return (key: string) => canEdit(views, edits, key);
	},
}));

// authFetch only adds the session token; component tests check the request itself, so it behaves as fetch.
jest.mock('@/lib/auth/auth-fetch', () => ({
	authFetch: (input: string, init?: RequestInit) => fetch(input, init),
}));
