'use client';

import { useState, useEffect } from 'react';
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogDescription,
} from '@/components/ui/dialog';
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { translateError } from '@/lib/error-translator';
import {
	User,
	listUsers,
	createUser,
	deleteUser,
	updateUser,
	updateUserPassword,
} from '@/lib/users/users';
import { isSuperadmin, UserRole } from '@/constants/users/user-role';
import { useAuth } from '@/components/provider/auth-provider';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { CompanySettingsForm } from '@/components/business/company-settings/company-settings-form';
import { UsersTable } from './users-table';
import { UsersDialogForm, type UserFormData } from './users-dialog-form';

const EMPTY_FORM: UserFormData = {
	username: '',
	password: '',
	role: '',
	name: '',
	last_name: '',
	views: null,
	edits: null,
};

interface UsersDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export function UsersDialog({ open, onOpenChange }: UsersDialogProps) {
	const { toast } = useToast();
	const [users, setUsers] = useState<User[]>([]);
	const [loading, setLoading] = useState(false);
	const [showForm, setShowForm] = useState(false);
	const [editingUser, setEditingUser] = useState<User | null>(null);
	const [formData, setFormData] = useState<UserFormData>(EMPTY_FORM);
	const [saving, setSaving] = useState(false);
	const [showPassword, setShowPassword] = useState(false);
	const [userToDelete, setUserToDelete] = useState<User | null>(null);
	const [deleting, setDeleting] = useState(false);
	const { user: currentUser } = useAuth();

	const isCurrentUser = (user: User) => user.username === currentUser?.username;

	const loadUsers = async () => {
		setLoading(true);
		try {
			const { data, error } = await listUsers();
			if (error) {
				toast({
					title: 'Error al cargar usuarios',
					description: translateError(error) || 'Ocurrió un error al cargar los usuarios',
					variant: 'destructive',
				});
			} else {
				setUsers(data ?? []);
			}
		} catch (error: any) {
			toast({
				title: 'Error al cargar usuarios',
				description: translateError(error?.message) || 'Ocurrió un error al cargar los usuarios',
				variant: 'destructive',
			});
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		if (open) {
			loadUsers();
			setShowForm(false);
			setEditingUser(null);
			setFormData(EMPTY_FORM);
		}
	}, [open]);

	const handleEdit = (user: User) => {
		setEditingUser(user);
		setFormData({
			username: user.username,
			password: '',
			role: user.role,
			name: user.name || '',
			last_name: user.last_name || '',
			views: user.views ?? null,
			edits: user.edits ?? null,
		});
		setShowForm(true);
	};

	const handleSave = async () => {
		if (!formData.username || !formData.role) {
			toast({ title: 'Completá todos los campos', variant: 'destructive' });
			return;
		}

		setSaving(true);

		// Only a Superadmin can customize views and edits; for anyone else they are left untouched.
		const viewsChange = isSuperadmin(currentUser?.role)
			? { views: formData.views ?? null, edits: formData.edits ?? null }
			: {};

		if (editingUser) {
			const { error: updateError } = await updateUser(editingUser.uid_user!, {
				username: formData.username,
				role: formData.role as UserRole,
				name: formData.name,
				last_name: formData.last_name,
				...viewsChange,
			});

			if (updateError) {
				toast({
					title: 'Error al actualizar usuario',
					description: translateError(updateError) || 'Ocurrió un error al actualizar el usuario',
					variant: 'destructive',
				});
				setSaving(false);
				return;
			}

			if (formData.password) {
				const { error: pwError } = await updateUserPassword(
					editingUser.uid_user!,
					formData.password
				);

				if (pwError) {
					toast({
						title: 'Error al actualizar contraseña',
						description: translateError(pwError),
						variant: 'destructive',
					});
					setSaving(false);
					return;
				}
			}

			toast({
				title: 'Usuario actualizado',
				description: `${formData.username} ha sido actualizado correctamente.`,
			});
		} else {
			if (!formData.password) {
				toast({ title: 'La contraseña es obligatoria', variant: 'destructive' });
				setSaving(false);
				return;
			}

			const { error } = await createUser({
				username: formData.username,
				password: formData.password,
				role: formData.role as UserRole,
				name: formData.name,
				last_name: formData.last_name,
				...viewsChange,
			});

			if (error) {
				toast({
					title: 'Error al crear usuario',
					description: translateError(error),
					variant: 'destructive',
				});
				setSaving(false);
				return;
			}

			toast({
				title: 'Usuario creado',
				description: `${formData.username} ha sido creado correctamente.`,
			});
		}

		setShowForm(false);
		setEditingUser(null);
		setFormData(EMPTY_FORM);
		await loadUsers();
		setSaving(false);
	};

	const handleUpdateRole = async (user: User, newRole: string) => {
		if (!user.uid_user) return;

		const { error } = await updateUser(user.uid_user, { role: newRole as UserRole });

		if (error) {
			toast({
				title: 'Error al actualizar rol',
				description: translateError(error),
				variant: 'destructive',
			});
		} else {
			toast({
				title: 'Rol actualizado',
				description: `El rol de ${user.username} ahora es ${newRole}.`,
			});
			await loadUsers();
		}
	};

	const confirmDelete = async () => {
		const user = userToDelete;
		if (!user?.uid_user) {
			toast({
				title: 'Error al eliminar usuario',
				description: 'El usuario no tiene un ID válido.',
				variant: 'destructive',
			});
			setUserToDelete(null);
			return;
		}
		setDeleting(true);
		const { error } = await deleteUser(user.uid_user);
		setDeleting(false);
		setUserToDelete(null);
		if (error) {
			toast({
				title: 'Error al eliminar usuario',
				description: translateError(error),
				variant: 'destructive',
			});
		} else {
			toast({
				title: 'Usuario eliminado',
				description: `${user.username} ha sido eliminado correctamente.`,
			});
			await loadUsers();
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="bg-card !max-w-3xl max-h-[90vh] w-full md:w-auto overflow-y-auto">
				<DialogHeader>
					<DialogTitle className="text-foreground">
						{showForm
							? editingUser
								? 'Editar usuario'
								: 'Nuevo usuario'
							: 'Configuración y Usuarios'}
					</DialogTitle>
					<DialogDescription className="text-muted-foreground">
						{showForm
							? editingUser
								? 'Actualizá los datos del usuario'
								: 'Completá los datos del nuevo usuario'
							: 'Administrá los usuarios y los datos de la empresa'}
					</DialogDescription>
				</DialogHeader>

				{!showForm ? (
					<Tabs defaultValue="usuarios" className="w-full">
						<TabsList className="grid w-full grid-cols-2">
							<TabsTrigger value="usuarios">Usuarios</TabsTrigger>
							<TabsTrigger value="empresa">Empresa</TabsTrigger>
						</TabsList>
						<TabsContent value="usuarios">
							<UsersTable
								users={users}
								loading={loading}
								currentUser={currentUser}
								isCurrentUser={isCurrentUser}
								onEdit={handleEdit}
								onDelete={(user) => setUserToDelete(user)}
								onAdd={() => setShowForm(true)}
								onUpdateRole={handleUpdateRole}
							/>
						</TabsContent>
						<TabsContent value="empresa">
							<CompanySettingsForm />
						</TabsContent>
					</Tabs>
				) : (
					<UsersDialogForm
						editingUser={editingUser}
						formData={formData}
						setFormData={setFormData}
						saving={saving}
						showPassword={showPassword}
						setShowPassword={setShowPassword}
						handleSave={handleSave}
						callerRole={currentUser?.role}
						onCancel={() => {
							setShowForm(false);
							setEditingUser(null);
							setFormData(EMPTY_FORM);
						}}
					/>
				)}
			</DialogContent>
			<AlertDialog open={!!userToDelete} onOpenChange={(o) => !o && setUserToDelete(null)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>¿Eliminar usuario?</AlertDialogTitle>
					</AlertDialogHeader>
					<p className="text-sm text-muted-foreground">
						Esta acción no se puede deshacer. Se eliminará el usuario{' '}
						<strong>{userToDelete?.username}</strong> y no podrá iniciar sesión.
					</p>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
						<Button onClick={confirmDelete} disabled={deleting} variant="destructive">
							{deleting ? 'Eliminando...' : 'Eliminar'}
						</Button>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Dialog>
	);
}
