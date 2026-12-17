import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataManager } from '../../src/lib/core/dataManager.js';
import { setAppVersion } from '../../src/lib/utils/env.js';

const gameId = 'recovery-test';
const notice = () => document.querySelector('gameworks-save-recovery')?.shadowRoot;
const stored = () => JSON.parse(localStorage.getItem(gameId));
const storageFailure = () => {
    throw new DOMException('Storage full', 'QuotaExceededError');
};

let write;
let persist;

beforeEach(() => {
    vi.useFakeTimers();
    const entries = new Map();
    persist = (key, value) => entries.set(key, String(value));
    write = vi.fn(persist);
    vi.stubGlobal('localStorage', {
        getItem: key => entries.get(key) ?? null,
        setItem: write
    });
    setAppVersion('1.21.4');
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
});

describe('DataManager save recovery', () => {
    it('does not let an older instance retry after another instance saves the same game', () => {
        localStorage.setItem(gameId, JSON.stringify({ score: 1 }));
        const first = new DataManager(gameId);
        const second = new DataManager(gameId);
        write.mockClear().mockImplementationOnce(storageFailure);

        first.setValue('score', 2);
        second.setValue('score', 3);
        vi.advanceTimersByTime(400);

        expect(write).toHaveBeenCalledTimes(2);
        expect(stored()).toEqual({ score: 3 });
        expect(first.getValue('score')).toBe(2);
        expect(notice()).toBeUndefined();
    });

    it('retries only the newer request when both same-game instances fail', () => {
        const first = new DataManager(gameId);
        const second = new DataManager(gameId);
        write.mockImplementation(storageFailure);
        first.setValue('score', 2);
        vi.advanceTimersByTime(75);
        second.setValue('score', 3);
        write.mockImplementation(persist);

        vi.advanceTimersByTime(25);
        expect(stored()).toBeNull();
        vi.advanceTimersByTime(75);
        expect(stored()).toEqual({ score: 3 });
        expect(write).toHaveBeenCalledTimes(3);
    });

    it('removes a superseded notice and ignores a click on its detached button', () => {
        const first = new DataManager(gameId);
        const second = new DataManager(gameId);
        write.mockImplementation(storageFailure);
        first.setValue('score', 2);
        vi.advanceTimersByTime(400);
        const oldButton = notice().querySelector('button');

        write.mockImplementation(persist);
        second.setValue('score', 3);
        expect(notice()).toBeUndefined();
        write.mockClear();
        oldButton.click();
        expect(write).not.toHaveBeenCalled();
        expect(stored()).toEqual({ score: 3 });
    });

    it('automatically retries a temporary failure without showing a notice', () => {
        const manager = new DataManager(gameId);
        write.mockImplementationOnce(storageFailure);

        expect(manager.setValue('score', 10)).toBeUndefined();
        expect(write).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(99);
        expect(write).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(1);
        expect(write).toHaveBeenCalledTimes(2);
        expect(stored()).toEqual({ score: 10 });
        expect(notice()).toBeUndefined();
    });

    it('keeps pending values and closes the notice after a later normal save', () => {
        const manager = new DataManager(gameId);
        manager.setValue('score', 10);
        write.mockClear().mockImplementation(storageFailure);

        expect(manager.setValue('score', 20)).toBeUndefined();
        vi.advanceTimersByTime(399);
        expect(write).toHaveBeenCalledTimes(2);
        expect(notice()).toBeUndefined();
        vi.advanceTimersByTime(1);
        expect(write).toHaveBeenCalledTimes(3);
        expect(manager.getValue('score')).toBe(20);
        expect(stored()).toEqual({ score: 10 });
        expect(notice().querySelector('.title').textContent).toBe('保存に失敗しました');

        write.mockImplementation(persist);
        expect(manager.setSavedData('wallet', { coins: 5 })).toBeUndefined();
        expect(stored()).toEqual({ score: 20, wallet: { v: 1, d: { coins: 5 } } });
        expect(notice()).toBeUndefined();
    });

    it('keeps initialized and migrated values and manually retries the latest full cache', () => {
        const before = { wallet: { v: 0, d: { coins: 2 } } };
        localStorage.setItem(gameId, JSON.stringify(before));
        const manager = new DataManager(gameId);
        const migrate = vi.fn(({ coins }) => ({ coins: coins + 3 }));
        const init = vi.fn(() => ({ level: 1 }));
        write.mockImplementation(storageFailure);

        expect(manager.getSavedData('wallet', { init, 1: migrate })).toEqual({ coins: 5 });
        expect(manager.getSavedData('progress', { init })).toEqual({ level: 1 });
        expect(manager.setSavedData('bonus', { coins: 3 })).toBeUndefined();
        vi.advanceTimersByTime(400);
        const button = notice().querySelector('button');
        expect(button.textContent).toBe('再試行する');
        expect(button.tabIndex).toBe(-1);

        write.mockClear();
        expect(manager.getSavedData('wallet', { init, 1: migrate })).toEqual({ coins: 5 });
        expect(manager.getSavedData('progress', { init })).toEqual({ level: 1 });
        expect(migrate).toHaveBeenCalledTimes(1);
        expect(init).toHaveBeenCalledTimes(1);
        expect(write).not.toHaveBeenCalled();
        expect(stored()).toEqual(before);

        const visibleWhileWriting = [];
        write.mockImplementation(() => {
            visibleWhileWriting.push(Boolean(notice()));
            button.click();
            storageFailure();
        });
        button.click();
        expect(notice()).toBeUndefined();
        button.click();
        expect(write).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(399);
        expect(notice()).toBeUndefined();
        vi.advanceTimersByTime(1);
        expect(write).toHaveBeenCalledTimes(3);
        expect(visibleWhileWriting).toEqual([false, false, false]);
        const nextButton = notice().querySelector('button');
        expect(nextButton).not.toBe(button);
        expect(nextButton.textContent).toBe('再試行する');
        expect(stored()).toEqual(before);

        write.mockImplementation(persist);
        nextButton.click();
        expect(stored()).toEqual({
            wallet: { v: 1, d: { coins: 5 } },
            progress: { v: 1, d: { level: 1 } },
            bonus: { v: 1, d: { coins: 3 } }
        });
        expect(notice()).toBeUndefined();
    });

    it('keeps the existing timer and retries with changes from a failed normal save', () => {
        const manager = new DataManager(gameId);
        write.mockImplementation(storageFailure);
        manager.setValue('score', 10);
        vi.advanceTimersByTime(75);
        manager.setValue('level', 2);
        write.mockImplementation(persist);

        vi.advanceTimersByTime(25);
        expect(write).toHaveBeenCalledTimes(3);
        expect(stored()).toEqual({ score: 10, level: 2 });
        expect(notice()).toBeUndefined();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('cancels pending manual retries if a normal save succeeds', () => {
        const manager = new DataManager(gameId);
        write.mockImplementation(storageFailure);
        manager.setValue('score', 10);
        vi.advanceTimersByTime(400);
        const button = notice().querySelector('button');
        button.click();
        expect(notice()).toBeUndefined();
        write.mockImplementation(persist);
        manager.setValue('level', 2);
        const calls = write.mock.calls.length;

        vi.advanceTimersByTime(400);
        expect(write).toHaveBeenCalledTimes(calls);
        expect(stored()).toEqual({ score: 10, level: 2 });
        expect(notice()).toBeUndefined();
    });
});
