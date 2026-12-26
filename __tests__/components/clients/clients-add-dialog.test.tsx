import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ClientsAddDialog } from '@/components/business/clients/clients-add-dialog';
import { createClient, createClientFolder } from '@/lib/clients/clients';
import { createClientAction } from '@/actions/clients/create-client';
import { useToast } from '@/components/ui/use-toast';

jest.mock('@/lib/clients/clients', () => ({
	createClient: jest.fn(),
	createClientFolder: jest.fn(),
}));

jest.mock('@/actions/clients/create-client', () => ({
	createClientAction: jest.fn(),
}));

jest.mock('@/components/ui/use-toast', () => ({
	useToast: jest.fn(),
}));

jest.mock('@/components/ui/dialog', () => ({
	Dialog: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
	DialogContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
	DialogHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
	DialogTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
	DialogDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
	DialogFooter: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

jest.mock('@/components/ui/button', () => ({
	Button: ({
		children,
		type = 'button',
		...props
	}: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
		<button type={type} {...props}>
			{children}
		</button>
	),
}));

jest.mock('@/components/ui/input', () => {
	const React = require('react');

	return {
		Input: React.forwardRef(
			(props: React.InputHTMLAttributes<HTMLInputElement>, ref: React.Ref<HTMLInputElement>) => (
				<input ref={ref} {...props} />
			)
		),
	};
});
jest.mock('@/components/ui/label', () => ({
	Label: ({ children, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) => (
		<label {...props}>{children}</label>
	),
}));

jest.mock('@/components/ui/select', () => ({
	Select: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
	SelectContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
	SelectItem: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
	SelectTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
	SelectValue: ({ placeholder }: { placeholder?: string }) => <span>{placeholder}</span>,
}));

// The real picker (and the full architect form it can open) is unrelated to this suite's
// client-field assertions; the mocked Dialog above renders content regardless of `open`,
// so the real picker would otherwise double up labels like "Nombre (opcional)".
jest.mock('@/components/business/architects/architect-picker', () => ({
	ArchitectPicker: ({ id, value, onValueChange }: any) => (
		<input id={id} value={value} onChange={(e: any) => onValueChange(e.target.value)} />
	),
}));

describe('ClientsAddDialog', () => {
	const toast = jest.fn();

	beforeEach(() => {
		jest.clearAllMocks();
		(useToast as jest.Mock).mockReturnValue({ toast });
	});

	it('creates a client and its storage folder', async () => {
		(createClientAction as jest.Mock).mockResolvedValue({
			data: { id: 101 },
			error: null,
		});
		(createClientFolder as jest.Mock).mockResolvedValue({ data: {}, error: null });
		const onClientAdded = jest.fn();
		const onOpenChange = jest.fn();

		render(<ClientsAddDialog open onOpenChange={onOpenChange} onClientAdded={onClientAdded} />);

		fireEvent.change(screen.getByLabelText('Nombre (opcional)'), { target: { value: 'Juan' } });
		fireEvent.change(screen.getByLabelText('Apellido (opcional)'), { target: { value: 'Pérez' } });
		fireEvent.change(screen.getByLabelText('Razón social *'), {
			target: { value: 'Juan Pérez SRL' },
		});
		fireEvent.change(screen.getByLabelText('DNI/CUIT'), { target: { value: '12345678' } });
		fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'juan@example.com' } });
		fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '123456' } });
		fireEvent.change(screen.getByLabelText('Localidad'), { target: { value: 'Rosario' } });

		fireEvent.click(screen.getByRole('button', { name: 'Crear' }));

		await waitFor(() => {
			expect(createClientAction).toHaveBeenCalledWith({
				name: 'Juan',
				last_name: 'Pérez',
				identity_number: '12345678',
				email: 'juan@example.com',
				phone_number: '123456',
				locality: 'Rosario',
				contact_method: null,
				referred_to: null,
				fiscal_address: null,
				work_address: null,
				business_name: 'Juan Pérez SRL',
				payer_name: null,
				payer_phone_number: null,
				architect_id: null,
			});
		});

		expect(onClientAdded).toHaveBeenCalled();
		expect(onOpenChange).toHaveBeenCalledWith(false);
		expect(toast).toHaveBeenCalledWith(
			expect.objectContaining({
				title: 'Cliente creado',
			})
		);
	});

	it('updates an existing client without creating a folder', async () => {
		const onUpdateClient = jest.fn().mockResolvedValue(undefined);
		const onOpenChange = jest.fn();

		render(
			<ClientsAddDialog
				open
				onOpenChange={onOpenChange}
				clientToEdit={{
					id: 55,
					name: 'Ana',
					last_name: 'Lopez',
					business_name: 'Ana Lopez SRL',
					email: 'ana@example.com',
					phone_number: '999',
					locality: 'Córdoba',
					contact_method: 'WhatsApp',
					identity_number: '12345678',
				}}
				onUpdateClient={onUpdateClient}
			/>
		);

		fireEvent.change(screen.getByLabelText('Nombre (opcional)'), {
			target: { value: 'Ana María' },
		});
		fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));

		await waitFor(() => {
			expect(onUpdateClient).toHaveBeenCalledWith(
				expect.objectContaining({
					id: 55,
					name: 'Ana María',
					last_name: 'Lopez',
					email: 'ana@example.com',
					phone_number: '999',
					locality: 'Córdoba',
					contact_method: 'WhatsApp',
					identity_number: '12345678',
				})
			);
		});

		expect(createClient).not.toHaveBeenCalled();
		expect(createClientFolder).not.toHaveBeenCalled();
		expect(onOpenChange).toHaveBeenCalledWith(false);
		expect(toast).toHaveBeenCalledWith(
			expect.objectContaining({
				title: 'Cliente actualizado',
			})
		);
	});
	it('updates referred client information', async () => {
		const onUpdateClient = jest.fn().mockResolvedValue(undefined);
		const onOpenChange = jest.fn();

		render(
			<ClientsAddDialog
				open
				onOpenChange={onOpenChange}
				clientToEdit={{
					id: 55,
					name: 'Ana',
					last_name: 'Lopez',
					business_name: 'Ana Lopez SRL',
					email: 'ana@example.com',
					phone_number: '999',
					locality: 'Córdoba',
					contact_method: 'REFERIDO',
					referred_to: 'Pedro García',
					identity_number: '12345678',
				}}
				onUpdateClient={onUpdateClient}
			/>
		);

		expect(screen.getByDisplayValue('Pedro García')).toBeInTheDocument();

		fireEvent.change(screen.getByPlaceholderText('Nombre de quien lo refirió'), {
			target: { value: 'Juan Pérez' },
		});

		fireEvent.click(
			screen.getByRole('button', {
				name: 'Actualizar',
			})
		);

		await waitFor(() => {
			expect(onUpdateClient).toHaveBeenCalledWith(
				expect.objectContaining({
					id: 55,
					contact_method: 'REFERIDO',
					referred_to: 'Juan Pérez',
				})
			);
		});

		expect(toast).toHaveBeenCalledWith(
			expect.objectContaining({
				title: 'Cliente actualizado',
			})
		);
	});
});
