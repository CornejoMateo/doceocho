import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Building2, MoreHorizontal, User } from 'lucide-react';
import type { CardWithRelations } from './types';
import { formatCreatedAt } from '@/utils/format-date';
import { PRIORITY_COLORS, Priority, PRIORITY_OPTIONS } from '@/constants/kanban/priority';
import { getDueDateIcon } from '@/helpers/kanban/kanban-card';
import {
	formatCardClientName,
	formatCardClientSecondaryName,
	formatCardWorkName,
} from '@/helpers/kanban/card-links';

interface KanbanCardProps {
	card: CardWithRelations;
	onClick: () => void;
	dueDateToleranceYellow?: number; // Days before due date to show yellow warning
	dueDateToleranceRed?: number; // Days before due date to show red warning
}

export function KanbanCard({
	card,
	onClick,
	dueDateToleranceYellow = 2,
	dueDateToleranceRed = 0,
}: KanbanCardProps) {
	const yellowToleranceMs = dueDateToleranceYellow * 24 * 60 * 60 * 1000;
	const redToleranceMs = dueDateToleranceRed * 24 * 60 * 60 * 1000;
	const clientName = formatCardClientName(card.client);
	const clientSecondaryName = formatCardClientSecondaryName(card.client);
	const workName = formatCardWorkName(card.work);
	const isOverdue = card.due_date && new Date(card.due_date) < new Date() && !card.completed_at;
	const isCompleted = !!card.completed_at;

	const isRedAlert =
		card.due_date &&
		!isCompleted &&
		!isOverdue &&
		new Date(card.due_date) < new Date(Date.now() + redToleranceMs);

	const isYellowAlert =
		card.due_date &&
		!isCompleted &&
		!isOverdue &&
		!isRedAlert &&
		new Date(card.due_date) < new Date(Date.now() + yellowToleranceMs);

	const dueDateIcon = getDueDateIcon({
		isOverdue,
		isRedAlert,
		isYellowAlert,
		isCompleted,
	});

	const getLabel = (priority: Priority) => {
		return PRIORITY_OPTIONS.find((option) => option.value === priority)?.label;
	};

	return (
		<Card
			className="p-3 cursor-pointer hover:shadow-md transition-shadow group"
			onClick={onClick}
			style={{
				backgroundColor: card.color || undefined,
			}}
		>
			<h4 className="font-medium text-sm mb-2 line-clamp-2">{card.title}</h4>

			{/* What the card is about, so the board reads without opening every card. */}
			{(clientName || workName) && (
				<div className="mb-2 space-y-1">
					{clientName && (
						<div className="flex items-start gap-1.5 text-xs text-muted-foreground">
							<User className="h-3 w-3 shrink-0 mt-0.5" />
							<div className="min-w-0">
								<div className="truncate">{clientName}</div>
								{clientSecondaryName && <div className="truncate">{clientSecondaryName}</div>}
							</div>
						</div>
					)}
					{workName && (
						<div className="flex items-center gap-1.5 text-xs text-muted-foreground">
							<Building2 className="h-3 w-3 shrink-0" />
							<span className="truncate">{workName}</span>
						</div>
					)}
				</div>
			)}

			{card.description && (
				<p className="text-xs text-muted-foreground mb-2 line-clamp-2">{card.description}</p>
			)}

			<div className="flex items-center justify-between mt-2">
				<div className="flex items-center gap-2">
					{card.due_date && (
						<div className="flex items-center gap-1 text-xs">
							{dueDateIcon}
							<span
								className={
									isOverdue || isRedAlert
										? 'text-red-500'
										: isYellowAlert
											? 'text-yellow-500'
											: isCompleted
												? 'text-green-500'
												: 'text-muted-foreground'
								}
							>
								{formatCreatedAt(card.due_date)}
							</span>
						</div>
					)}

					{card.priority !== 'none' && (
						<Badge variant="secondary" className={`text-xs ${PRIORITY_COLORS[card.priority]}`}>
							{getLabel(card.priority)}
						</Badge>
					)}
				</div>

				<div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
					<Button variant="ghost" size="icon" className="h-6 w-6">
						<MoreHorizontal className="h-4 w-4" />
					</Button>
				</div>
			</div>
		</Card>
	);
}
