export interface ResizeHost {
    contentEl: HTMLElement;
    separator: HTMLElement;
    isVertical(): boolean;
    getHeight(): number;
    setHeight(height: number): void;
    persist(): void;
    registerDomEvent<K extends keyof HTMLElementEventMap>(
        el: HTMLElement,
        type: K,
        cb: (event: HTMLElementEventMap[K]) => void,
    ): void;
}

/** Handles vertical navigation separator pointer dragging, keyboard adjustments, and double-click reset. */
export function attachSeparatorResize(host: ResizeHost): { finish: (commit: boolean) => void } {
    let state: { pointer: number; startY: number; startHeight: number; height: number } | null = null;

    const finish = (commit: boolean): void => {
        if (!state) return;
        const active = state;
        state = null;
        if (!commit) host.setHeight(active.startHeight);
        if (host.separator.hasPointerCapture?.(active.pointer)) host.separator.releasePointerCapture(active.pointer);
        host.contentEl.removeClass('fpv-resizing');
        host.persist();
    };

    host.registerDomEvent(host.separator, 'pointerdown', (event: PointerEvent) => {
        if (state || event.button !== 0 || !host.isVertical()) return;
        const height = host.contentEl.getBoundingClientRect().height;
        if (!height) return;
        event.preventDefault();
        host.separator.focus({ preventScroll: true });
        state = { pointer: event.pointerId, startY: event.clientY, startHeight: host.getHeight(), height };
        host.separator.setPointerCapture(event.pointerId);
        host.contentEl.addClass('fpv-resizing');
    });
    host.registerDomEvent(host.separator, 'pointermove', (event: PointerEvent) => {
        if (state && state.pointer === event.pointerId) {
            host.setHeight(state.startHeight + (event.clientY - state.startY) / state.height * 100);
        }
    });
    host.registerDomEvent(host.separator, 'pointerup', (event: PointerEvent) => {
        if (state?.pointer === event.pointerId) finish(true);
    });
    host.registerDomEvent(host.separator, 'pointercancel', () => finish(false));
    host.registerDomEvent(host.separator, 'lostpointercapture', () => finish(true));
    host.registerDomEvent(host.separator, 'keydown', (event: KeyboardEvent) => {
        if (event.key === 'Escape' && state) { finish(false); return; }
        const step = event.shiftKey ? 5 : 2;
        const value = event.key === 'ArrowUp' ? host.getHeight() - step
            : event.key === 'ArrowDown' ? host.getHeight() + step
            : event.key === 'Home' ? 20 : event.key === 'End' ? 60 : null;
        if (value === null) return;
        event.preventDefault();
        host.setHeight(value);
        host.persist();
    });
    host.registerDomEvent(host.separator, 'dblclick', () => {
        host.setHeight(36);
        host.persist();
    });

    return { finish };
}
