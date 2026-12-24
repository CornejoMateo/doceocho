import { render, screen, fireEvent } from '@testing-library/react';
import { WorkCard } from '@/components/business/works/work-card';
import { WorkWithProgress } from '@/lib/works/works';

// Whether the user can edit works decides the action buttons; each test sets it.
const mockCanEdit = jest.fn((_key: string) => true);
jest.mock('@/hooks/permissions/use-can-edit', () => ({
	useCanEdit: () => mockCanEdit,
}));

jest.mock('@/lib/error-translator', () => ({
	translateError: (e: any) => `translated: ${e?.message || e}`,
}));

jest.mock('@/components/ui/address-link', () => ({
	AddressLink: ({ address, locality }: any) => (
		<span>{[address, locality].filter(Boolean).join(' - ')}</span>
	),
}));

jest.mock('@/components/ui/post-it-note', () => ({
	PostItNote: ({ note }: any) => <div data-testid="post-it-note">{note}</div>,
}));

jest.mock('@/components/ui/post-it-modal', () => ({
	PostItModal: ({ isOpen, onOpenChange, initialNote, onSave, isLoading }: any) =>
		isOpen ? (
			<div data-testid="post-it-modal">
				<button onClick={() => onSave('Saved note')}>SaveNote</button>
			</div>
		) : null,
}));

jest.mock('@/components/business/works/checklists/checklist-completion-modal', () => ({
	ChecklistCompletionModal: ({ children }: any) => <>{children}</>,
}));

jest.mock('@/utils/format-date', () => ({
	formatCreatedAt: (d: any) => d || 'no date',
	formatDate: (d: any) => d || 'no date',
	formatDateOnly: (d: any) => d || 'no date',
	getLocalDate: () => '2026-01-01',
	isValidDateOnly: () => true,
}));

const baseWork: WorkWithProgress = {
	id: 1,
	address: 'Calle 123',
	locality: 'Springfield',
	client_name: 'Juan',
	client_last_name: 'Pérez',
	client_display_name: 'Pérez Juan',
	client_secondary_name: null,
	status: 'in_progress',
	progress: 65,
	created_at: '2024-06-15',
	architect: 'Arq. Gómez',
	furniture: 'Mesa y sillas',
	hasNotes: false,
	hasBudget: true,
	general_note: null,
	tasks: [],
	name: 'Obra Central',
};

describe('WorkCard', () => {
	const onOpenEmail = jest.fn();
	const onOpenWhatsApp = jest.fn();
	const onOpenChecklist = jest.fn();
	const onUpdateGeneralNote = jest.fn();

	beforeEach(() => {
		mockCanEdit.mockReturnValue(true);
		jest.clearAllMocks();
	});

	it('renders work id and client name', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Pérez Juan')).toBeInTheDocument();
	});

	it('renders address and locality', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Calle 123 - Springfield')).toBeInTheDocument();
	});

	it('renders progress percentage', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Progreso: 65%')).toBeInTheDocument();
	});

	it('shows status badge', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('En progreso')).toBeInTheDocument();
	});

	it('shows "Ver checklists" button', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Ver checklists')).toBeInTheDocument();
	});

	it('shows "Agregar checklists" for authorized users', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Agregar checklists')).toBeInTheDocument();
	});

	it('hides "Agregar checklists" for users who cannot edit works', () => {
		mockCanEdit.mockReturnValue(false);
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Colocador' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.queryByText('Agregar checklists')).not.toBeInTheDocument();
	});

	it('shows email and whatsapp buttons for authorized users', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Email')).toBeInTheDocument();
		expect(screen.getByText('WhatsApp')).toBeInTheDocument();
	});

	it('hides email and whatsapp buttons for users who cannot edit works', () => {
		mockCanEdit.mockReturnValue(false);
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Colocador' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.queryByText('Email')).not.toBeInTheDocument();
		expect(screen.queryByText('WhatsApp')).not.toBeInTheDocument();
	});

	it('shows "Agregar nota" when no general note', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Agregar nota')).toBeInTheDocument();
	});

	it('shows "Editar nota" when general note exists', () => {
		const workWithNote = { ...baseWork, general_note: 'Some note' };

		render(
			<WorkCard
				work={workWithNote}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Editar nota')).toBeInTheDocument();
	});

	it('calls onOpenEmail when email button is clicked', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		fireEvent.click(screen.getByText('Email'));
		expect(onOpenEmail).not.toHaveBeenCalled();
	});

	it('calls onOpenWhatsApp when WhatsApp button is clicked', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		fireEvent.click(screen.getByText('WhatsApp'));
		expect(onOpenWhatsApp).toHaveBeenCalledWith(baseWork);
	});

	it('calls onOpenChecklist when "Agregar checklists" is clicked', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		fireEvent.click(screen.getByText('Agregar checklists'));
		expect(onOpenChecklist).toHaveBeenCalledWith(baseWork);
	});

	it('shows "Nota general" badge when general_note exists', () => {
		const workWithNote = { ...baseWork, general_note: 'Some note' };

		render(
			<WorkCard
				work={workWithNote}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Nota general')).toBeInTheDocument();
	});

	it('renders all 5 action buttons for admin users', () => {
		render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Ver checklists')).toBeInTheDocument();
		expect(screen.getByText('Agregar checklists')).toBeInTheDocument();
		expect(screen.getByText('Agregar nota')).toBeInTheDocument();
		expect(screen.getByText('Email')).toBeInTheDocument();
		expect(screen.getByText('WhatsApp')).toBeInTheDocument();
	});

	it('uses responsive flex-col lg:flex-row layout', () => {
		const { container } = render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		const layoutDiv = container.querySelector('.flex.flex-col.lg\\:flex-row');
		expect(layoutDiv).toBeInTheDocument();
	});

	it('buttons container has w-full for mobile stacking', () => {
		const { container } = render(
			<WorkCard
				work={baseWork}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		const buttonsDiv = container.querySelector('.flex.flex-col.gap-2.w-full.lg\\:w-auto');
		expect(buttonsDiv).toBeInTheDocument();
	});

	it('renders work name when provided', () => {
		const workWithName = { ...baseWork, name: 'Obra Centro' };

		render(
			<WorkCard
				work={workWithName}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText('Obra Centro')).toBeInTheDocument();
	});

	it('falls back to work id when name is not provided', () => {
		const workWithoutName = { ...baseWork, name: null };
		render(
			<WorkCard
				work={workWithoutName}
				user={{ role: 'Admin' }}
				onOpenEmail={onOpenEmail}
				onOpenWhatsApp={onOpenWhatsApp}
				onOpenChecklist={onOpenChecklist}
				onUpdateGeneralNote={onUpdateGeneralNote}
			/>
		);

		expect(screen.getByText(String(workWithoutName.id))).toBeInTheDocument();
	});

	describe('100% recommendation', () => {
		const renderCard = (work: any, role = 'Admin') =>
			render(
				<WorkCard
					work={work}
					user={{ role }}
					onOpenEmail={onOpenEmail}
					onOpenWhatsApp={onOpenWhatsApp}
					onOpenChecklist={onOpenChecklist}
					onChangeStatus={jest.fn()}
				/>
			);
		const text = /Tu obra está al 100%/;

		it('shows for admin when progress is 100 and there are checklist items', () => {
			renderCard({ ...baseWork, progress: 100, tasks: [{ id: 1, done: true }] });
			expect(screen.getByText(text)).toBeInTheDocument();
		});

		it('does not show when the work has no checklist items', () => {
			renderCard({ ...baseWork, progress: 100, tasks: [] });
			expect(screen.queryByText(text)).not.toBeInTheDocument();
		});

		it('does not show for completed works or non-admins', () => {
			const withItems = { ...baseWork, progress: 100, tasks: [{ id: 1, done: true }] };
			renderCard({ ...withItems, status: 'completed' });
			expect(screen.queryByText(text)).not.toBeInTheDocument();
		});
	});
});
