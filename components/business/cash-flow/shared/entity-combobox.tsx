'use client';

import { useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export type EntityComboboxOption = {
	id: number;
	label: string;
	sublabel?: string | null;
	keywords?: string[];
};

type EntityComboboxProps = {
	value: string;
	onValueChange: (value: string) => void;
	options: EntityComboboxOption[];
	placeholder: string;
	searchPlaceholder?: string;
	emptyLabel?: string;
	disabled?: boolean;
	id?: string;
	invalid?: boolean;
	// Overrides the default token filter; same signature cmdk's Command `filter` prop expects.
	filter?: (value: string, search: string, keywords?: string[]) => number;
};

// Strips accents and lowercases, so search is accent- and case-insensitive.
function normalize(text: string): string {
	return text
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase();
}

function tokenFilter(value: string, search: string, keywords?: string[]): number {
	const tokens = normalize(search).trim().split(/\s+/).filter(Boolean);
	if (tokens.length === 0) return 1;
	const haystack = normalize([value, ...(keywords ?? [])].join(' '));
	return tokens.every((token) => haystack.includes(token)) ? 1 : 0;
}

// Generic searchable Popover+Command select, shared by party (client/supplier) and work pickers.
export function EntityCombobox({
	value,
	onValueChange,
	options,
	placeholder,
	searchPlaceholder = 'Buscar...',
	emptyLabel = 'No encontrado',
	disabled = false,
	id,
	invalid = false,
	filter = tokenFilter,
}: EntityComboboxProps) {
	const [open, setOpen] = useState(false);
	const selected = options.find((option) => String(option.id) === value);

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					id={id}
					type="button"
					variant="outline"
					role="combobox"
					aria-expanded={open}
					aria-invalid={invalid}
					className="w-full justify-between font-normal"
					disabled={disabled}
				>
					<span className="truncate">{selected ? selected.label : placeholder}</span>
					<ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
				</Button>
			</PopoverTrigger>
			<PopoverContent className="w-[--radix-popover-trigger-width] p-0">
				<Command filter={filter}>
					<CommandInput placeholder={searchPlaceholder} />
					<CommandList>
						<CommandEmpty>{emptyLabel}</CommandEmpty>
						<CommandGroup>
							{options.map((option) => (
								<CommandItem
									key={option.id}
									value={String(option.id)}
									keywords={[
										option.label,
										...(option.sublabel ? [option.sublabel] : []),
										...(option.keywords ?? []),
									]}
									onSelect={() => {
										onValueChange(String(option.id));
										setOpen(false);
									}}
								>
									<div className="flex flex-col">
										<span>{option.label}</span>
										{option.sublabel && (
											<span className="text-xs text-muted-foreground">{option.sublabel}</span>
										)}
									</div>
									<Check
										className={cn(
											'ml-auto h-4 w-4',
											value === String(option.id) ? 'opacity-100' : 'opacity-0'
										)}
									/>
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
