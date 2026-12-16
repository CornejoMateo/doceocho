/**
 * @jest-environment node
 */

// Real coverage for the "edit implies view" invariant on app/api/users/route.ts
// (see .kb/decisions/edit-view-invariant-users-permissions.md). Asserts the exact
// object the route passes to supabase .insert()/.update().

import { POST, PUT } from '@/app/api/users/route';
import { getDefaultViews } from '@/helpers/permissions/views';

jest.mock('@supabase/supabase-js', () => ({
	createClient: jest.fn(),
}));

jest.mock('@/helpers/users/auth-admin', () => ({
	requireAdmin: jest.fn(),
}));

const requireAdmin = jest.mocked(require('@/helpers/users/auth-admin').requireAdmin);
const mockCreateClient = jest.mocked(require('@supabase/supabase-js').createClient);

function mockSupabase(overrides: Record<string, any> = {}) {
	const chain: Record<string, jest.Mock> = {
		select: jest.fn().mockReturnThis(),
		order: jest.fn().mockReturnThis(),
		eq: jest.fn().mockReturnThis(),
		maybeSingle: jest.fn(),
		single: jest.fn(),
		insert: jest.fn(),
		update: jest.fn().mockReturnThis(),
		delete: jest.fn(),
		...overrides,
	};

	const admin = {
		createUser: jest.fn(),
		deleteUser: jest.fn(),
		updateUserById: jest.fn(),
	};

	mockCreateClient.mockReturnValue({
		auth: { admin },
		from: jest.fn(() => chain),
	});

	return { chain, admin };
}

const putRequest = (body: unknown) =>
	new Request('http://localhost/api/users', {
		method: 'PUT',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});

const postRequest = (body: unknown) =>
	new Request('http://localhost/api/users', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});

beforeEach(() => {
	jest.clearAllMocks();
	process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://test.url';
	process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
});

describe('PUT /api/users - edit implies view', () => {
	it('an Admin with null stored views: edits-only update keeps role defaults, never reduced, plus the edit keys', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain } = mockSupabase();
		chain.single
			.mockResolvedValueOnce({ data: { role: 'Admin' }, error: null }) // target role fetch
			.mockResolvedValueOnce({ data: { views: null }, error: null }) // current stored views fetch
			.mockResolvedValueOnce({ data: { uid_user: 'target' }, error: null }); // final update return

		const res = await PUT(putRequest({ uid_user: 'target', edits: ['clients.budgets'] }));

		expect(res.status).toBe(200);
		const updateArg = chain.update.mock.calls[0][0];
		expect(updateArg.edits).toEqual(['clients.budgets']);

		const adminDefaults = getDefaultViews('Admin');
		// Never reduced: every default view the Admin role has is still present.
		expect(updateArg.views).toEqual(expect.arrayContaining(adminDefaults));
		// Plus the edit key and its module key.
		expect(updateArg.views).toEqual(expect.arrayContaining(['clients', 'clients.budgets']));
	});

	it('a user with a stored views list: edits-only update keeps the stored list plus implied views', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain } = mockSupabase();
		chain.single
			.mockResolvedValueOnce({ data: { role: 'Taller' }, error: null }) // target role fetch
			.mockResolvedValueOnce({ data: { views: ['clients'] }, error: null }) // current stored views fetch
			.mockResolvedValueOnce({ data: { uid_user: 'target' }, error: null }); // final update return

		const res = await PUT(putRequest({ uid_user: 'target', edits: ['clients.budgets'] }));

		expect(res.status).toBe(200);
		const updateArg = chain.update.mock.calls[0][0];
		expect(updateArg.views).toEqual(['clients', 'clients.budgets']);
		expect(updateArg.edits).toEqual(['clients.budgets']);
	});

	it('views-only update: edits is not present in the update payload', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain } = mockSupabase();
		chain.single
			.mockResolvedValueOnce({ data: { role: 'Taller' }, error: null }) // target role fetch
			.mockResolvedValueOnce({ data: { edits: null }, error: null }) // current stored edits fetch
			.mockResolvedValueOnce({ data: { uid_user: 'target' }, error: null }); // final update return

		const res = await PUT(putRequest({ uid_user: 'target', views: ['supplies'] }));

		expect(res.status).toBe(200);
		const updateArg = chain.update.mock.calls[0][0];
		expect(updateArg.views).toEqual(['supplies']);
		expect(updateArg).not.toHaveProperty('edits');
	});

	it('views-only update that drops a view backing a stored edit prunes that edit', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain } = mockSupabase();
		chain.single
			.mockResolvedValueOnce({ data: { role: 'Taller' }, error: null }) // target role fetch
			.mockResolvedValueOnce({ data: { edits: ['clients.budgets'] }, error: null }) // current stored edits fetch
			.mockResolvedValueOnce({ data: { uid_user: 'target' }, error: null }); // final update return

		const res = await PUT(putRequest({ uid_user: 'target', views: ['clients'] }));

		expect(res.status).toBe(200);
		const updateArg = chain.update.mock.calls[0][0];
		expect(updateArg.views).toEqual(['clients']);
		expect(updateArg.edits).toEqual([]);
	});

	it('views-only update that keeps every view a stored edit needs leaves edits out of the payload', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain } = mockSupabase();
		chain.single
			.mockResolvedValueOnce({ data: { role: 'Taller' }, error: null }) // target role fetch
			.mockResolvedValueOnce({ data: { edits: ['clients.budgets'] }, error: null }) // current stored edits fetch
			.mockResolvedValueOnce({ data: { uid_user: 'target' }, error: null }); // final update return

		const res = await PUT(
			putRequest({ uid_user: 'target', views: ['clients', 'clients.budgets', 'kanban'] })
		);

		expect(res.status).toBe(200);
		const updateArg = chain.update.mock.calls[0][0];
		expect(updateArg.views).toEqual(['clients', 'clients.budgets', 'kanban']);
		expect(updateArg).not.toHaveProperty('edits');
	});

	it('views reset to null with stored edits still covered by role defaults leaves edits untouched', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain } = mockSupabase();
		chain.single
			.mockResolvedValueOnce({ data: { role: 'Admin' }, error: null }) // target role fetch
			.mockResolvedValueOnce({ data: { edits: ['clients.budgets'] }, error: null }) // current stored edits fetch
			.mockResolvedValueOnce({ data: { uid_user: 'target' }, error: null }); // final update return

		const res = await PUT(putRequest({ uid_user: 'target', views: null }));

		expect(res.status).toBe(200);
		const updateArg = chain.update.mock.calls[0][0];
		expect(updateArg.views).toBeNull();
		expect(updateArg).not.toHaveProperty('edits');
	});

	it('a failed stored-edits fetch on a views-only update returns an error and never calls update', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain } = mockSupabase();
		chain.single
			.mockResolvedValueOnce({ data: { role: 'Taller' }, error: null }) // target role fetch
			.mockResolvedValueOnce({ data: null, error: { message: 'db down' } }); // current stored edits fetch fails

		const res = await PUT(putRequest({ uid_user: 'target', views: ['clients'] }));
		const body = await res.json();

		expect(res.status).toBe(400);
		expect(body.error).toBe('Usuario no encontrado');
		expect(chain.update).not.toHaveBeenCalled();
	});

	it('views and edits sent together where views lack an edit key: edit key and module key get added', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain } = mockSupabase();
		chain.single
			.mockResolvedValueOnce({ data: { role: 'Taller' }, error: null }) // target role fetch
			.mockResolvedValueOnce({ data: { uid_user: 'target' }, error: null }); // final update return

		const res = await PUT(
			putRequest({ uid_user: 'target', views: ['clients'], edits: ['clients.budgets'] })
		);

		expect(res.status).toBe(200);
		const updateArg = chain.update.mock.calls[0][0];
		expect(updateArg.views).toEqual(['clients', 'clients.budgets']);
		expect(updateArg.edits).toEqual(['clients.budgets']);
	});

	it('edits: null leaves views untouched (not present in the update payload)', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain } = mockSupabase();
		chain.single
			.mockResolvedValueOnce({ data: { role: 'Taller' }, error: null }) // target role fetch
			.mockResolvedValueOnce({ data: { uid_user: 'target' }, error: null }); // final update return

		const res = await PUT(putRequest({ uid_user: 'target', edits: null }));

		expect(res.status).toBe(200);
		const updateArg = chain.update.mock.calls[0][0];
		expect(updateArg.edits).toBeNull();
		expect(updateArg).not.toHaveProperty('views');
	});

	it('edits: [] leaves views untouched (not present in the update payload)', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain } = mockSupabase();
		chain.single
			.mockResolvedValueOnce({ data: { role: 'Taller' }, error: null }) // target role fetch
			.mockResolvedValueOnce({ data: { uid_user: 'target' }, error: null }); // final update return

		const res = await PUT(putRequest({ uid_user: 'target', edits: [] }));

		expect(res.status).toBe(200);
		const updateArg = chain.update.mock.calls[0][0];
		expect(updateArg.edits).toEqual([]);
		expect(updateArg).not.toHaveProperty('views');
	});

	it('a non-Superadmin caller sending views or edits gets 403 and no DB call happens before it', async () => {
		requireAdmin.mockResolvedValue({ id: 'admin-uid', role: 'Admin' });
		const { chain, admin } = mockSupabase();

		const res = await PUT(putRequest({ uid_user: 'target', views: ['clients'] }));
		const body = await res.json();

		expect(res.status).toBe(403);
		expect(body.error).toBe('Solo un Superadmin puede personalizar las vistas y los permisos');
		expect(chain.select).not.toHaveBeenCalled();
		expect(chain.eq).not.toHaveBeenCalled();
		expect(chain.single).not.toHaveBeenCalled();
		expect(chain.update).not.toHaveBeenCalled();
		expect(admin.updateUserById).not.toHaveBeenCalled();
	});
});

describe('POST /api/users - edit implies view', () => {
	it('edits with no views for an Admin: insert views include role defaults plus the implied views', async () => {
		requireAdmin.mockResolvedValue({ id: 'super-uid', role: 'Superadmin' });
		const { chain, admin } = mockSupabase();
		admin.createUser.mockResolvedValue({ data: { user: { id: 'new-uid' } }, error: null });
		chain.insert.mockResolvedValue({ error: null });

		const res = await POST(
			postRequest({
				username: 'nuevo',
				password: '123456',
				role: 'Admin',
				edits: ['clients.budgets'],
			})
		);

		expect(res.status).toBe(200);
		const insertArg = chain.insert.mock.calls[0][0];
		expect(insertArg.edits).toEqual(['clients.budgets']);

		const adminDefaults = getDefaultViews('Admin');
		expect(insertArg.views).toEqual(expect.arrayContaining(adminDefaults));
		expect(insertArg.views).toEqual(expect.arrayContaining(['clients', 'clients.budgets']));
	});

	it('neither views nor edits sent: insert writes null for both, nothing implied', async () => {
		requireAdmin.mockResolvedValue({ id: 'admin-uid', role: 'Admin' });
		const { chain, admin } = mockSupabase();
		admin.createUser.mockResolvedValue({ data: { user: { id: 'new-uid' } }, error: null });
		chain.insert.mockResolvedValue({ error: null });

		const res = await POST(postRequest({ username: 'nuevo', password: '123456', role: 'Taller' }));

		expect(res.status).toBe(200);
		const insertArg = chain.insert.mock.calls[0][0];
		expect(insertArg.views).toBeNull();
		expect(insertArg.edits).toBeNull();
	});
});
