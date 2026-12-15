import {cleanup} from '@testing-library/react';
import {afterEach} from 'vitest';

// What jsdom does not have
window.matchMedia ??= ((query: string) => ({matches: false, media: query, addEventListener() {}, removeEventListener() {}})) as unknown as typeof window.matchMedia;
window.scrollTo = () => {};
Element.prototype.scrollIntoView = () => {};
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };

afterEach(cleanup);
