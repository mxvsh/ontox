import {
	type PointerEvent,
	type RefObject,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";

export interface View {
	/** Where the drawing's top left corner is, in pixels of the frame. */
	x: number;
	y: number;
	scale: number;
}

interface Size {
	width: number;
	height: number;
}

const PADDING = 20;
const MAX_SCALE = 2.5;
const MAX_FIT_SCALE = 1.1;

/** Pointer travel below this is a click, not a drag. */
const DRAG_THRESHOLD = 4;

function fitInto(frame: Size, content: Size): View {
	const scale = Math.min(
		(frame.width - PADDING * 2) / content.width,
		(frame.height - PADDING * 2) / content.height,
		MAX_FIT_SCALE,
	);
	return {
		scale,
		x: (frame.width - content.width * scale) / 2,
		y: (frame.height - content.height * scale) / 2,
	};
}

/**
 * Pan and zoom for a drawing of a known size. The drawing is fitted to its frame,
 * and fitted again when the frame changes, until the reader moves it.
 */
export function useViewport(
	frame: RefObject<HTMLElement | null>,
	content: Size,
	/** Scrolling pans. Otherwise it is left to the page. */
	captureScroll: boolean,
) {
	const [view, setView] = useState<View>();
	const [resizes, setResizes] = useState(0);
	const moved = useRef(false);
	const dragged = useRef(false);
	const pointers = useRef(new Map<number, { x: number; y: number }>());
	const travel = useRef(0);
	const { width, height } = content;

	const fit = useCallback(() => {
		const size = frame.current?.getBoundingClientRect();
		if (!size || size.width === 0 || size.height === 0) return;
		moved.current = false;
		setView(fitInto(size, { width, height }));
	}, [frame, width, height]);

	useEffect(() => {
		if (!frame.current) return;
		const observer = new ResizeObserver(() => {
			if (!moved.current) fit();
			setResizes((n) => n + 1);
		});
		observer.observe(frame.current);
		return () => observer.disconnect();
	}, [frame, fit]);

	const panBy = useCallback((dx: number, dy: number) => {
		moved.current = true;
		setView((v) => v && { ...v, x: v.x + dx, y: v.y + dy });
	}, []);

	/** Centres something in the drawing, if it is outside the frame or behind `cover`. */
	const reveal = useCallback(
		(target: Element, cover?: Element | null) => {
			const box = frame.current?.getBoundingClientRect();
			if (!box) return;
			const item = target.getBoundingClientRect();
			const right = Math.min(
				box.right,
				cover?.getBoundingClientRect().left ?? box.right,
			);
			// On a phone the panel covers everything, so there is nowhere to go.
			if (right - box.left < item.width) return;
			const visible =
				item.left >= box.left &&
				item.right <= right &&
				item.top >= box.top &&
				item.bottom <= box.bottom;
			if (visible) return;
			const dx = (box.left + right) / 2 - (item.left + item.right) / 2;
			const dy = (box.top + box.bottom) / 2 - (item.top + item.bottom) / 2;
			setView((v) => v && { ...v, x: v.x + dx, y: v.y + dy });
		},
		[frame],
	);

	/** Keeps the point under the cursor where it is. Without one, the centre. */
	const zoomBy = useCallback(
		(factor: number, clientX?: number, clientY?: number) => {
			const box = frame.current?.getBoundingClientRect();
			if (!box) return;
			moved.current = true;
			const px = clientX === undefined ? box.width / 2 : clientX - box.left;
			const py = clientY === undefined ? box.height / 2 : clientY - box.top;
			setView((v) => {
				if (!v) return v;
				// Large drawings may already be fitted below the usual minimum.
				const min = Math.min(0.1, fitInto(box, { width, height }).scale);
				const scale = Math.min(MAX_SCALE, Math.max(min, v.scale * factor));
				const ratio = scale / v.scale;
				return {
					scale,
					x: px - (px - v.x) * ratio,
					y: py - (py - v.y) * ratio,
				};
			});
		},
		[frame, width, height],
	);

	useEffect(() => {
		const element = frame.current;
		if (!element) return;
		const onWheel = (event: WheelEvent) => {
			// Pinching a trackpad arrives as scrolling with Ctrl held.
			const zooming = event.ctrlKey || event.metaKey;
			if (!zooming && !captureScroll) return;
			event.preventDefault();
			const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
			if (zooming) {
				const delta = Math.max(-60, Math.min(60, event.deltaY * unit));
				zoomBy(Math.exp(-delta * 0.01), event.clientX, event.clientY);
			} else panBy(-event.deltaX * unit, -event.deltaY * unit);
		};
		// React listens passively, which would let the page scroll as well.
		element.addEventListener("wheel", onWheel, { passive: false });
		return () => element.removeEventListener("wheel", onWheel);
	}, [frame, captureScroll, panBy, zoomBy]);

	const onPointerDown = (event: PointerEvent) => {
		if (event.pointerType === "mouse" && event.button !== 0) return;
		if (pointers.current.size === 0) {
			travel.current = 0;
			dragged.current = false;
		}
		pointers.current.set(event.pointerId, {
			x: event.clientX,
			y: event.clientY,
		});
	};

	const onPointerMove = (event: PointerEvent) => {
		const previous = pointers.current.get(event.pointerId);
		if (!previous) return;
		const next = { x: event.clientX, y: event.clientY };
		const dx = next.x - previous.x;
		const dy = next.y - previous.y;
		travel.current += Math.hypot(dx, dy);
		if (travel.current < DRAG_THRESHOLD) return;
		if (!dragged.current) {
			dragged.current = true;
			frame.current?.setPointerCapture(event.pointerId);
		}
		pointers.current.set(event.pointerId, next);
		const other = [...pointers.current].find(([id]) => id !== event.pointerId);
		if (!other) {
			panBy(dx, dy);
			return;
		}
		const [, still] = other;
		const before = Math.hypot(previous.x - still.x, previous.y - still.y);
		const after = Math.hypot(next.x - still.x, next.y - still.y);
		if (before > 0)
			zoomBy(after / before, (next.x + still.x) / 2, (next.y + still.y) / 2);
	};

	const onPointerEnd = (event: PointerEvent) => {
		pointers.current.delete(event.pointerId);
	};

	return {
		view,
		/** How often the frame was measured. Zero until the drawing is in place. */
		resizes,
		fit,
		reveal,
		zoomBy,
		/** Spread on the frame. */
		handlers: {
			onPointerDown,
			onPointerMove,
			onPointerUp: onPointerEnd,
			onPointerCancel: onPointerEnd,
			// A mouse that is released outside the window never says so.
			onPointerLeave: (event: PointerEvent) => {
				if (!dragged.current) onPointerEnd(event);
			},
			/** Letting go of a drag shouldn't also press what is under it. */
			onClickCapture: (event: { stopPropagation: () => void }) => {
				if (dragged.current) event.stopPropagation();
				dragged.current = false;
			},
		},
	};
}
