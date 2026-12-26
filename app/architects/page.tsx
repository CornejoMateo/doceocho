import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { ArchitectManagement } from '@/components/business/architects/architect-management';
import { Suspense } from 'react';

export default function ArchitectsPage() {
	return (
		<DashboardLayout>
			<Suspense fallback={<div>Cargando...</div>}>
				<ArchitectManagement />
			</Suspense>
		</DashboardLayout>
	);
}
