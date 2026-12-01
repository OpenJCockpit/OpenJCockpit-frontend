import { act } from '@testing-library/react';

import { NOTICE_MS, useUiStore } from './uiStore';

const show = (text: string) => act(() => useUiStore.getState().showNotice(text));

beforeEach(() => {
  vi.useFakeTimers();
  act(() => useUiStore.getState().clearNotice());
});
afterEach(() => vi.useRealTimers());

describe('notice', () => {
  it('shows a message and clears it after the timeout', () => {
    show('hi');
    expect(useUiStore.getState().notice?.text).toBe('hi');
    act(() => void vi.advanceTimersByTime(NOTICE_MS - 1));
    expect(useUiStore.getState().notice?.text).toBe('hi');
    act(() => void vi.advanceTimersByTime(1));
    expect(useUiStore.getState().notice).toBeUndefined();
  });

  it('a new notice replaces the old one and restarts the timer', () => {
    show('first');
    act(() => void vi.advanceTimersByTime(NOTICE_MS - 100));
    show('second');
    act(() => void vi.advanceTimersByTime(NOTICE_MS - 100));
    expect(useUiStore.getState().notice?.text).toBe('second');
    act(() => void vi.advanceTimersByTime(100));
    expect(useUiStore.getState().notice).toBeUndefined();
  });

  it('clearNotice cancels the timer', () => {
    show('x');
    act(() => useUiStore.getState().clearNotice());
    expect(useUiStore.getState().notice).toBeUndefined();
    show('y');
    act(() => void vi.advanceTimersByTime(NOTICE_MS - 1));
    expect(useUiStore.getState().notice?.text).toBe('y');
  });

  it("leaves a notice alone when it was replaced behind the timer's back", () => {
    show('x');
    act(() => useUiStore.setState({ notice: { id: -1, text: 'other' } }));
    act(() => void vi.advanceTimersByTime(NOTICE_MS));
    expect(useUiStore.getState().notice?.text).toBe('other');
  });
});
