import { fireEvent, render } from '@testing-library/react';
import { useRef, type RefObject } from 'react';

import { useEnterToEdit } from './useEnterToEdit';

function Harness({
  inside,
  enabled,
  onEnter,
  refOverride,
}: {
  inside: boolean;
  enabled: boolean;
  onEnter: () => void;
  refOverride?: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEnterToEdit(refOverride ?? ref, enabled, onEnter);
  const root = <div ref={ref} data-testid="root" />;
  return inside ? (
    <div className="react-flow__node" data-testid="wrapper">
      {root}
    </div>
  ) : (
    root
  );
}

describe('useEnterToEdit', () => {
  it('fires on Enter targeted at the node wrapper, and not for other keys or targets', () => {
    const onEnter = vi.fn();
    const { getByTestId } = render(<Harness inside enabled onEnter={onEnter} />);
    fireEvent.keyDown(getByTestId('wrapper'), { key: 'a' });
    fireEvent.keyDown(getByTestId('root'), { key: 'Enter' });
    expect(onEnter).not.toHaveBeenCalled();
    fireEvent.keyDown(getByTestId('wrapper'), { key: 'Enter' });
    expect(onEnter).toHaveBeenCalledTimes(1);
  });

  it('does nothing when disabled', () => {
    const onEnter = vi.fn();
    const { getByTestId } = render(<Harness inside enabled={false} onEnter={onEnter} />);
    fireEvent.keyDown(getByTestId('wrapper'), { key: 'Enter' });
    expect(onEnter).not.toHaveBeenCalled();
  });

  it('does nothing outside a React Flow node, or without a mounted element', () => {
    const onEnter = vi.fn();
    const { getByTestId, unmount } = render(<Harness inside={false} enabled onEnter={onEnter} />);
    fireEvent.keyDown(getByTestId('root'), { key: 'Enter' });
    expect(onEnter).not.toHaveBeenCalled();
    unmount();
    render(<Harness inside enabled onEnter={onEnter} refOverride={{ current: null }} />);
    expect(onEnter).not.toHaveBeenCalled();
  });
});
