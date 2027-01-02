'use client';

import * as React from 'react';
import { flushSync } from 'react-dom';
import { Input } from '@/components/ui/input';

type TimeInputProps = Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'type'> & {
	value: string;
	onChange: (value: string) => void;
};

// "HH:mm" or "HH:mm:ss" -> "HH:mm" display text, "" if not parseable
function toDisplayText(value: string): string {
	const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value);
	if (!match) return '';
	return `${match[1].padStart(2, '0')}:${match[2]}`;
}

// Splits raw typed digits into hour/minute segments, rejecting impossible hour/minute combos as you type
function buildSegments(digits: string): { hour: string; minute: string } {
	let hour = '';
	let minute = '';
	let hourLocked = false;
	for (const ch of digits) {
		if (!hourLocked) {
			if (hour === '') {
				hour = ch;
				if (ch >= '3') hourLocked = true; // single-digit hour (3-9), no second hour digit possible
				continue;
			}
			if (hour === '2' && ch > '3') {
				hourLocked = true; // hour stays "2"; this digit starts the minutes instead
			} else {
				hour += ch;
				hourLocked = true;
				continue;
			}
		}
		if (minute.length === 0) {
			if (ch <= '5') minute = ch; // minute's tens digit can't exceed 5
		} else if (minute.length === 1) {
			minute += ch;
		}
	}
	return { hour, minute };
}

function formatTypingDisplay(hour: string, minute: string): string {
	if (hour === '') return '';
	return minute === '' ? hour : `${hour}:${minute}`;
}

// Completes a short form ("9" -> "09:00") or returns "" when nothing was typed
function completeSegments(hour: string, minute: string): string {
	if (hour === '') return '';
	const h = hour.padStart(2, '0');
	const m = minute === '' ? '00' : minute.padStart(2, '0');
	return `${h}:${m}`;
}

// 24h text input that mimics native <input type="time"> without the browser's locale-dependent AM/PM UI
function TimeInput({ value, onChange, onBlur, onKeyDown, ...props }: TimeInputProps) {
	const [text, setText] = React.useState(() => toDisplayText(value));
	const prevValueRef = React.useRef(value);

	// Resync local text when the value changes from outside (not from our own onChange)
	if (value !== prevValueRef.current) {
		prevValueRef.current = value;
		const formatted = toDisplayText(value);
		if (formatted !== text) setText(formatted);
	}

	const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
		if (digits.length === 0) {
			setText('');
			prevValueRef.current = '';
			onChange('');
			return;
		}
		const { hour, minute } = buildSegments(digits);
		if (minute.length === 2) {
			// hour+minute are both complete: show and emit the final padded value right away
			const finalValue = completeSegments(hour, minute);
			setText(finalValue);
			prevValueRef.current = finalValue;
			onChange(finalValue);
		} else {
			setText(formatTypingDisplay(hour, minute));
		}
	};

	// Completes short forms on blur/Enter; flushSync so the parent's state is committed
	// before the browser can submit a form on Enter.
	const commit = () => {
		const digits = text.replace(/\D/g, '');
		const { hour, minute } = buildSegments(digits);
		const finalValue = completeSegments(hour, minute);
		// Leaving an untouched field must not report a change
		if (finalValue === toDisplayText(value)) {
			setText(finalValue);
			return;
		}
		prevValueRef.current = finalValue;
		flushSync(() => {
			setText(finalValue);
			onChange(finalValue);
		});
	};

	const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
		commit();
		onBlur?.(e);
	};

	const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
		if (e.key === 'Enter') commit();
		onKeyDown?.(e);
	};

	return (
		<Input
			{...props}
			type="text"
			inputMode="numeric"
			onFocus={(e) => {
				e.target.select();
				props.onFocus?.(e);
			}}
			placeholder="--:--"
			value={text}
			onChange={handleChange}
			onBlur={handleBlur}
			onKeyDown={handleKeyDown}
		/>
	);
}

export { TimeInput };
